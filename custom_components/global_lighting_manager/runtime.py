"""One serialized runtime per configuration entry."""

import asyncio
import logging
from collections import deque
from copy import copy, deepcopy
from time import monotonic

from homeassistant.core import callback
from homeassistant.helpers.event import (
    async_track_point_in_utc_time,
    async_track_state_change_event,
)
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from . import engine, inputs
from .availability import Availability, authorized
from .exceptions import Agenda
from .exceptions import calendars as calendar_ids
from .journal import Journal
from .schedule import application_states, build, expiry, night_state

DOMAIN = "global_lighting_manager"
MODES = ("observe", "control", "inhibited")
STALE_SECONDS = 90
_LOGGER = logging.getLogger(__name__)


class Manager:
    def __init__(self, hass, entry):
        self.hass = hass
        self.entry = entry
        self.store = Store(hass, 1, f"{DOMAIN}.{entry.entry_id}")
        self.lock = hass.data.setdefault("_glm_lock", asyncio.Lock())
        self.status = {}
        self.availability = Availability()
        self.listeners = set()
        self.reports = {}
        self.input_reports = {}
        self.lux = {}
        self.input_edges = {}
        self.agenda = Agenda()
        self.journal = Journal(hass, f"{DOMAIN}.{entry.entry_id}")
        self.log = deque(maxlen=150)
        # No queued calls. A later cycle re-evaluates any deferred light.
        self.inflight = hass.data.setdefault("_glm_inflight", {})
        self.sent = {}
        self.delivery = {}
        self.ack = {}
        self.unsubscribe = self.cancel = None
        self.stopped = False
        self.pending = False
        self.last_cycle = None
        self.duration = None
        self.last_success = None
        self.cycle_failed = False
        self.pausing = 0
        self.faults = set()
        self.recovering = False

    async def load(self):
        data = await self.store.async_load()
        if data is None:
            data = dict(
                cfg=engine.initial(self.entry.data["lights"]), state={}, revision=0
            )
        self.data = data
        await self.journal.load()
        engine.validate(self.cfg)
        # Legacy entries already controlling a light must keep operating.
        data.setdefault(
            "mode",
            "control"
            if any(l["live"] for l in self.cfg["lights"].values())
            else "observe",
        )
        if data["mode"] not in MODES:
            data["mode"] = "inhibited"
        self.watch()

    @property
    def mode(self):
        return self.data["mode"]

    @property
    def healthy(self):
        return bool(
            not self.stopped
            and not self.cycle_failed
            and self.last_success is not None
            and monotonic() - self.last_success < STALE_SECONDS
        )

    def control_blockers(self):
        """Explain the existing activation checks without issuing any commands."""
        selected = [k for k, light in self.cfg["lights"].items() if light["live"]]
        blockers = {}
        if not self.healthy or self.pausing or not self.hass.is_running:
            blockers["engine_not_ready"] = []
        if not selected:
            blockers["no_authorized_lights"] = []
        if self.data["state"].get("sessions"):
            blockers["active_sessions"] = []
        for k in selected:
            checks = self.status.get(k, {}).get("checks", {})
            if not checks.get("ready"):
                for reason in checks.get("reasons") or ["checks_pending"]:
                    blockers.setdefault(reason, []).append(k)
        return [dict(reason=reason, lights=lights) for reason, lights in blockers.items()]

    @property
    def ready(self):
        return not self.control_blockers()

    @property
    def errors(self):
        return (
            sum(bool(r.get("checks", {}).get("reasons")) for r in self.status.values())
            + len(self.agenda.failed)
            + int(not self.healthy)
        )

    def incidents(self):
        if not self.cfg.get("delivery", {}).get("alerts", True):
            return []
        issues = [] if self.healthy else ["Motor sin ciclo válido reciente"]
        issues.extend(
            "Calendario no disponible · " + k for k in sorted(self.agenda.failed)
        )
        if self.mode == "control":
            details = self.availability.details
            live = {k for k, light in self.cfg["lights"].items() if light["live"]}
            for group in details.get("authorities", []):
                affected = [k for k in group["lights"] if k in live]
                if affected and group["kind"] == "unknown" and not group["pending"]:
                    issues.append(
                        f"Autoridad no disponible · {group['entity']} "
                        f"({group['required']}) · " + ", ".join(affected)
                    )
            for k, r in self.status.items():
                if k not in live:
                    continue
                if k in details.get("delivery_failures", []):
                    issues.append(
                        f"{k} · Sin confirmación tras {r['delivery']['attempts']} intentos"
                    )
                if r.get("gate") in ("missing_bridge", "not_dimmable", "duplicate_owner"):
                    issues.append(k + " · " + r["gate"])
                if k in details.get("unavailable", []) and k not in details["pending"]:
                    issues.append(k + " · unavailable")
        return issues

    def diagnostics(self):
        return dict(
            healthy=self.healthy,
            ready=self.ready,
            control_blockers=self.control_blockers(),
            errors=self.errors,
            availability=self.availability.details,
            last_cycle=self.last_cycle.isoformat() if self.last_cycle else None,
            duration=self.duration,
        )

    def notify(self):
        for listener in tuple(self.listeners):
            listener()

    async def watchdog(self, _):
        # Runs independently of the normal scheduling path. Never queue
        # overlapping retries behind a stalled controller.
        if self.stopped or not self.hass.is_running or self.healthy:
            return
        self.notify()
        if self.recovering or self.lock.locked() or self.agenda.lock.locked():
            return
        self.recovering = True
        try:
            await self.run()
        finally:
            self.recovering = False

    def checks(self, k, light, result, problem):
        state = self.hass.states.get(k)
        colors = (
            set(state.attributes.get("supported_color_modes") or []) if state else set()
        )
        if k.startswith("switch."):
            colors = {"onoff"}
        actual = self.brightness(k)
        authority = self.read(light["guard"])
        scheduled = bool(light["enabled"] and light["profile"])
        target = result["level"]
        reasons = []
        if actual is None:
            reasons.append("unavailable")
        if scheduled and result["scheduled"] is None:
            reasons.append("no_scene")
        if target is None:
            reasons.append("no_target")
        if colors == {"onoff"} and target not in (0, 100, None):
            reasons.append("not_dimmable")
        if not authorized(light, authority):
            reasons.append("blocked")
        if problem:
            reasons.append(problem)
        if light.get("bridge") and not self.hass.services.has_service(
            "rest_command", light["bridge"]
        ):
            reasons.append("missing_bridge")
        if any(
            other is not self and other.cfg["lights"].get(k, {}).get("live")
            for other in self.hass.data[DOMAIN].values()
        ):
            reasons.append("duplicate_owner")

        return dict(
            ready=not reasons,
            reasons=reasons,
            scheduled=scheduled,
            dimmable=None if not colors else colors != {"onoff"},
            guard=bool(light["guard"]),
            limits=[light["minimum"], light["maximum"]],
            permitted=light["live"],
        )

    @property
    def cfg(self):
        return self.data["cfg"]

    @property
    def location(self):
        c = self.hass.config
        return c.latitude, c.longitude, c.elevation

    def stop(self):
        self.stopped = True
        if self.unsubscribe:
            self.unsubscribe()
        if self.cancel:
            self.cancel()

    def watch(self):
        if self.unsubscribe:
            self.unsubscribe()
        ids = set(self.cfg["lights"]) | calendar_ids(self.cfg)
        self.input_sources = {b["entity"] for b in self.cfg.get("inputs", [])
                              if b["kind"] != "service"}
        ids.update(self.input_sources)
        ids.update(b["meter"] for b in self.cfg.get("inputs", []) if b.get("meter"))
        self.input_reports.clear()
        self.input_edges.clear()
        ids.update(
            e["trigger"] for e in self.cfg["effects"].values() if e.get("trigger")
        )

        self.monitored = set()

        def collect(node):
            if node.get("op") == "last_on":
                self.monitored.add(node["entity"])
            if "entity" in node:
                ids.add(node["entity"])
            for child in node.get("items", []):
                collect(child)

        for e in self.cfg["effects"].values():
            collect(e.get("conditions", {}))
        for l in self.cfg["lights"].values():
            ids.update(x for x in (l["guard"], l["contact"]) if x)
        self.unsubscribe = (
            async_track_state_change_event(self.hass, list(ids), self.changed)
            if ids
            else None
        )

    def read(self, key):
        s = self.hass.states.get(key) if key else None
        return s.state if s else None

    def brightness(self, key):
        s = self.hass.states.get(key)
        if not s or s.state not in ("on", "off"):
            return None
        if s.state == "off":
            return 0
        if key.startswith("switch."):
            return 100
        raw = s.attributes.get("brightness")
        modes = set(s.attributes.get("supported_color_modes") or [])
        if raw is None:
            return 100 if not modes or modes == {"onoff"} else None
        return max(1, round(raw * 100 / 255)) if engine.number(raw, 0, 255) else None

    @callback
    def changed(self, event):
        entity = event.data["entity_id"]
        self.agenda.retry.pop(entity, None)
        new = event.data.get("new_state")
        self.availability.observe(
            self.cfg["lights"], entity, new.state if new else None,
            dt_util.now().timestamp(), self.log,
        )
        if entity in self.input_sources and new:
            stamp = getattr(new, "last_updated", None)
            if stamp is not None:
                if entity in self.input_edges and stamp <= self.input_edges[entity]:
                    return
                self.input_edges[entity] = stamp
        if entity in self.input_sources or event.data["entity_id"] in self.monitored or any(
            e.get("trigger") == event.data["entity_id"]
            for e in self.cfg["effects"].values()
        ):
            self.hass.async_create_task(
                self.run("trigger", event.data["entity_id"], event.data)
            )
            return
        if not self.pending:
            self.pending = True
            self.hass.async_create_task(self.run())

    async def tick(self, _):
        await self.run()

    def preview(self, node):
        """Read a draft against HA without scheduling or changing a session."""
        engine.validate_filter(node)
        now = dt_util.now()
        trace = []
        engine.matches(
            node,
            self.hass.states.get,
            now.timestamp(),
            [],
            dict(local=now, last=self.data["state"].get("last_on", {}), trace=trace),
        )
        return trace

    async def run(self, op="tick", key=None, value=None, *, grants=None):
        if self.stopped:
            return
        pause = op == "mode" and key in ("observe", "inhibited")
        if pause:
            self.pausing += 1
        try:
            return await self._cycle(op, key, value, grants)
        except Exception:
            if op == "tick" or pause:
                self.cycle_failed = True
                self.pending = False
                self.notify()
            raise
        finally:
            if pause:
                self.pausing -= 1

    async def _cycle(self, op, key, value, grants=None):
        preview = op == "review"
        if preview:
            op = "save"
        newly_live = []
        started = monotonic()
        if op == "mode":
            engine.check(key in MODES, "Invalid mode")
            if key != "control":
                # Disarm before computing schedules, even if a calculation fails.
                async with self.lock:
                    if self.stopped:
                        return
                    if self.mode != key:
                        self.data["mode"] = key
                        self.data["revision"] += 1
                        self.sent.clear()
                        self.ack.clear()
                        await self.store.async_save(self.data)
                        self.notify()
        if op in ("save", "tick") and self.hass.is_running:
            config = engine.validate(value) if op == "save" else self.cfg
            ids = calendar_ids(config)
            if ids:
                await self.agenda.refresh(self.hass, ids, dt_util.now())
        async with self.lock:
            if self.stopped:
                return
            if op == "tick":
                self.pending = False
            now = dt_util.now()
            ts = now.timestamp()
            # Previous configuration is immutable and never participates in arbitration.
            candidate = dict(self.data, cfg=deepcopy(self.cfg), state=deepcopy(self.data["state"]))
            cfg = candidate["cfg"]
            state = candidate["state"]
            if op == "save":
                engine.check(key == candidate["revision"], "configuration changed")
                cfg = engine.validate(value)
                for other in self.hass.data[DOMAIN].values():
                    if other is self:
                        continue
                    for k, l in cfg["lights"].items():
                        engine.check(
                            not (
                                l["live"] and other.cfg["lights"].get(k, {}).get("live")
                            ),
                            "duplicate live light",
                        )
                prior = candidate.pop("previous", None)
                copies = candidate.get("revisions", [])
                candidate["previous"] = dict(cfg=self.cfg, revision=self.data["revision"], at=ts)
                candidate["revisions"] = ([prior, *copies] if prior else copies)[:cfg.get("journal", {}).get("copies", 5) - 1]
                candidate["cfg"] = cfg
                candidate["revision"] += 1
                for k, old in self.cfg["lights"].items():
                    revised = cfg["lights"].get(k, {})
                    if (
                        old.get("live")
                        and old.get("bridge")
                        and (
                            not revised.get("live")
                            or revised.get("bridge") != old["bridge"]
                        )
                    ):
                        engine.check(
                            not self.status.get(k, {}).get("arrival_end"),
                            "Cancel arrival before disconnecting a local timer",
                        )
                for ident in list(state.get("history", {})):
                    if cfg["lights"].get(ident, {}).get("contact") != self.cfg[
                        "lights"
                    ].get(ident, {}).get("contact"):
                        state["history"].pop(ident, None)
            engine.expire(state, cfg, ts)
            calendars = build(cfg, now, self.location, self.agenda.days)
            hold = state.setdefault("hold", {})
            for k, l in cfg["lights"].items():
                if l["enabled"] and l["profile"]:
                    hold.pop(k, None)
                elif k not in hold:
                    previous_manual = state["manual"].pop(k, None)
                    current = self.status.get(k, {})
                    saved = (
                        current.get("scheduled")
                        if current.get("end") is not None
                        else self.brightness(k)
                    )
                    if previous_manual is not None:
                        saved = previous_manual["level"]
                    if saved is not None:
                        hold[k] = saved
            for k in set(hold) - cfg["lights"].keys():
                del hold[k]
            due = [ts + 30]
            edge = None
            if op == "save":
                for eid, old in self.cfg["effects"].items():
                    revised = cfg["effects"].get(eid, {})
                    if (
                        old["kind"] != revised.get("kind")
                        and eid in state["sessions"]
                        and revised
                    ):
                        raise ValueError("Stop the action before changing its type")
                    if old.get("trigger") != revised.get("trigger"):
                        state.get("events", {}).pop(eid, None)
            if op == "trigger":
                old, new = value.get("old_state"), value.get("new_state")
                if (
                    old
                    and new
                    and old.state != new.state
                    and not {old.state, new.state}.intersection(
                        {"unknown", "unavailable"}
                    )
                ):
                    edge = (key, old.state, new.state)
            reports = {
                k: v
                for k, v in self.reports.items()
                if k in cfg["effects"]
                and cfg["effects"][k] == self.cfg["effects"].get(k)
            }
            engine.automate(
                cfg, state, self.hass.states.get, ts, due, edge, now, reports
            )
            if op == "session":
                effect = cfg["effects"][key]
                if effect["kind"] == "event":
                    if not value:
                        reports[key] = dict(at=ts, reason="cancel", trace=[])
                        state["events"].setdefault(key, {})["cancel"] = True
                        engine.session(state, cfg["effects"], key, False, ts)
                    elif key not in state["sessions"]:
                        engine.session(state, cfg["effects"], key, True, ts)
                        state["sessions"][key].update(test=True, end=ts + 30)
                else:
                    engine.session(state, cfg["effects"], key, value, ts)
            problems = {}
            record_for = {}
            for k, l in cfg["lights"].items():
                if not l["contact"]:
                    continue
                try:
                    record = self.read(l["contact"]) or ""
                    record_for[k] = record
                    engine.reconcile(
                        state,
                        k,
                        l,
                        record,
                        now,
                        calendars.get(l["profile"], []),
                        self.location,
                    )
                except (TypeError, ValueError, OverflowError, OSError):
                    problems[k] = "local_sync"
            if op == "retry":
                engine.check(
                    key in cfg["lights"]
                    and self.mode == "control"
                    and cfg["lights"][key]["live"]
                    and self.delivery.get(key, {}).get("phase") == "failed",
                    "No failed command",
                )
                self.sent.pop(key, None)
            if op in ("manual", "targets"):
                targets = [key] if op == "manual" else engine.targets(cfg, key)
                engine.check(
                    value is None or engine.number(value, 0, 100), "Invalid level"
                )
                for ident in targets:
                    l = cfg["lights"][ident]
                    state.setdefault("ordered", {})[ident] = ts
                    end = expiry(
                        value, now, calendars.get(l["profile"], []), self.location
                    )
                    manual = value
                    if not l["enabled"] or not l["profile"]:
                        if value is not None:
                            hold[ident] = value
                        manual = None
                    engine.manual(state, ident, manual, end)
            if op == "save":
                for k, l in cfg["lights"].items():
                    if l["live"] and not self.cfg["lights"].get(k, {}).get("live"):
                        newly_live.append(k)
                        engine.check(
                            self.mode == "control" or not state["sessions"],
                            "Stop sessions before enabling control",
                        )
                        if not l.get("contact"):
                            state["manual"].pop(k, None)
                        if not l["enabled"] or not l["profile"]:
                            current = self.brightness(k)
                            engine.check(current is not None, "unknown current output")
                            hold[k] = current
            if (
                op == "save"
                and self.mode == "control"
                and not any(l["live"] for l in cfg["lights"].values())
            ):
                candidate["mode"] = "observe"
            if op == "mode" and key == "control" and self.mode != "control":
                engine.check(
                    value is None or value == candidate["revision"],
                    "configuration changed",
                )
                engine.check(
                    not self.pausing and self.healthy and self.hass.is_running,
                    "Engine not ready",
                )
                engine.check(
                    not state["sessions"], "Stop sessions before enabling control"
                )
                engine.check(
                    any(l["live"] for l in cfg["lights"].values()),
                    "No authorized lights",
                )
                for k, l in cfg["lights"].items():
                    if not l["live"]:
                        continue
                    if not l["enabled"] or not l["profile"]:
                        hold[k] = self.brightness(k)
                    if not l["contact"]:
                        state["manual"].pop(k, None)
                    result = engine.resolve(
                        cfg, state, k, calendars.get(l["profile"], []), ts
                    )
                    checks = self.checks(k, l, result, problems.get(k))
                    engine.check(
                        checks["ready"], k + ": " + ", ".join(checks["reasons"])
                    )
                candidate["mode"] = "control"
                candidate["revision"] += 1
                self.sent.clear()
                self.ack.clear()
            old_inputs = self.input_reports.copy()
            staged = copy(self) if op == "save" else self
            if staged is not self:
                staged.input_reports = self.input_reports.copy()
            inputs.measure_lux(staged, cfg, ts, due)
            held = inputs.apply(
                staged, cfg, state, op, key, value, calendars, ts,
                candidate["mode"] == "control" and self.hass.is_running and not self.pausing,
                solar=lambda threshold: night_state(now, self.location, threshold, due),
            )
            application = application_states(cfg, state, now, self.location, due)
            if op == "save":
                plan = {}
                for k in newly_live:
                    light = cfg["lights"][k]
                    result = engine.resolve(cfg, state, k, calendars.get(light["profile"], []), ts, held.get(k), application)
                    if self.mode == "control":
                        engine.check(not self.pausing and self.healthy and self.hass.is_running,
                                     "Engine not ready")
                        checks = self.checks(k, light, result, problems.get(k))
                        engine.check(checks["ready"], k + ": " + ", ".join(checks["reasons"]))
                        engine.check(k not in self.inflight, k + ": pending")
                    target = result["level"]
                    plan[k] = dict(
                        actual=self.brightness(k), target=target, source=result["source"],
                        send=target is not None and self.mode == "control" and (bool(light.get("bridge")) or
                            self.brightness(k) != (max(1, round(target)) if target else 0)),
                        actions=[eid for eid, effect in cfg["effects"].items()
                                 if effect["enabled"] and engine.action_level(cfg, effect, k) >= 0],
                    )
                if preview:
                    return plan
                if self.mode == "control" and (plan or grants):
                    engine.check(grants == plan, "review_permissions")
            if candidate != self.data:
                await self.store.async_save(candidate)
                self.data = candidate
                if op == "save":
                    self.lux = staged.lux
                    self.input_reports = staged.input_reports
                    self.watch()
                    ids = calendar_ids(cfg)
                    self.agenda.failed.intersection_update(ids)
                    for removed in self.agenda.retry.keys() - ids:
                        self.agenda.days.pop(removed, None)
                        self.agenda.retry.pop(removed, None)
            self.reports = reports
            for group in ("sessions", "manual"):
                due.extend(s["end"] for s in state[group].values() if s["end"] > ts)
            policy = cfg.get("delivery", {})
            retries = policy.get("retries", 3)
            delay = policy.get("delay", 5)
            wake = []
            for removed in self.delivery.keys() - cfg["lights"].keys():
                self.sent.pop(removed, None)
                self.delivery.pop(removed)
                self.ack.pop(removed, None)
            previous = self.status
            # One wait budget for the entire batch, even with many slow devices.
            wait_until = monotonic() + 0.1
            self.status = {}
            self.faults.intersection_update(cfg["lights"])
            for k, l in cfg["lights"].items():
                events = calendars.get(l["profile"], [])
                result = engine.resolve(cfg, state, k, events, ts, held.get(k), application)
                self.status[k] = result
                if result["upcoming"]:
                    due.append(result["upcoming"][0])
                actual = self.brightness(k)
                authority = self.read(l["guard"])
                if not l["live"] or result["level"] == actual or self.mode != "control":
                    self.faults.discard(k)
                result["checks"] = self.checks(k, l, result, problems.get(k))
                mode = engine.gate(l, actual, authority)
                if k in problems and l["live"]:
                    mode = problems[k]
                if (
                    l.get("bridge")
                    and mode == "ready"
                    and self.read(l["contact"]) != record_for.get(k)
                ):
                    mode = "local_sync"
                result.update(actual=actual, authority=authority, gate=mode)
                if mode == "ready" and any(
                    other is not self and other.cfg["lights"].get(k, {}).get("live")
                    for other in self.hass.data[DOMAIN].values()
                ):
                    mode = "duplicate_owner"
                    result["gate"] = mode
                if self.mode != "control" or self.pausing:
                    mode = "observe" if self.mode == "observe" else "inhibited"
                elif (
                    mode == "ready" and "missing_bridge" in result["checks"]["reasons"]
                ):
                    mode = "missing_bridge"
                result["gate"] = mode
                report = self.delivery[k] = self.delivery.get(
                    k, dict(attempts=0)
                ).copy()
                result["delivery"] = report
                if k in self.inflight:
                    report.update(phase="pending" if mode == "ready" else mode)
                    wake.append(dt_util.now().timestamp() + 0.5)
                    if mode != "ready":
                        self.sent.pop(k, None)
                        self.ack.pop(k, None)
                    continue
                if mode != "ready":
                    report.update(phase=mode, next=None)
                    self.faults.discard(k)
                    self.sent.pop(k, None)
                    self.ack.pop(k, None)
                    continue
                target = result["level"]
                if target is not None:
                    target = max(1, round(target)) if target else 0
                bridge = l.get("bridge")
                deadline = result["arrival_end"]
                signature = (
                    target,
                    deadline,
                    record_for.get(k),
                    l["manual"],
                    bridge,
                    result["transition"],
                )
                arm = bridge and self.ack.get(k) != signature
                prior = self.sent.get(k)
                reversing = prior and prior[0][0] != target and ts < prior[1]
                if target is None or (actual == target and not arm and not reversing):
                    last = self.sent.pop(k, None)
                    if last and last[0] == signature and target is not None:
                        report.update(confirmed=ts, error=None)
                    report.update(
                        phase="confirmed" if target is not None else "no_target",
                        next=None,
                    )
                    continue
                last, until = self.sent.get(k, (None, 0))
                if last == signature:
                    if ts < until:
                        report["phase"] = (
                            "pending"
                            if report.get("error")
                            else "transition"
                            if ts < report["fade_end"]
                            else "pending"
                        )
                        wake.append(until)
                        if ts < report["fade_end"]:
                            wake.append(report["fade_end"])
                        continue
                    report["error"] = report.get("error") or "unconfirmed"
                    if report["attempts"] > retries:
                        report.update(phase="failed", next=None)
                        self.faults.add(k)
                        continue
                else:
                    report.update(attempts=0, error=None)
                    self.faults.discard(k)
                report.update(phase="recalculating", next=None)
                if self.stopped:
                    return
                if min(due) <= dt_util.now().timestamp():
                    result["gate"] = "recalculating"
                    continue
                if not self.hass.is_running:
                    result["gate"] = "starting"
                    continue
                params = {"entity_id": k}
                entity = self.hass.states.get(k)
                colors = ["onoff"] if k.startswith("switch.") else entity.attributes.get("supported_color_modes", [])
                if target and target < 100 and set(colors or []) == {"onoff"}:
                    report.update(phase="not_dimmable", next=None)
                    result["gate"] = "not_dimmable"
                    continue
                if target and set(colors or []) != {"onoff"}:
                    params["brightness_pct"] = round(target)
                if not k.startswith("switch.") and entity.attributes.get("supported_features", 0) & 32:
                    params["transition"] = result["transition"]
                if len(self.inflight) >= 3:
                    report.update(phase="recalculating")
                    wake.append(dt_util.now().timestamp() + 0.5)
                    continue
                sent = dt_util.now().timestamp()
                fade_end = sent + (
                    result["transition"] if bridge or "transition" in params else 0
                )
                until = fade_end + delay * 2 ** report["attempts"]
                report.update(
                    attempts=report["attempts"] + 1,
                    sent=sent,
                    target=target,
                    fade_end=fade_end,
                    confirmed=None,
                    error=None,
                    next=until,
                    phase="retrying"
                    if last == signature
                    else ("transition" if fade_end > sent else "pending"),
                )
                self.ack.pop(k, None)
                self.sent[k] = (signature, until)
                wake.append(until)
                if sent < fade_end:
                    wake.append(fade_end)
                task = asyncio.create_task(self._deliver(
                    k, l, state, result, report, signature, target, deadline, params
                ))
                self.inflight[k] = task
                # Fast calls retain normal order. A stalled transport releases the cycle.
                await asyncio.wait({task}, timeout=max(0, wait_until - monotonic()))
                if not task.done():
                    wake.append(dt_util.now().timestamp() + 0.5)
            if self.stopped:
                return
            for row in self.status.values():
                row["phase"] = row["delivery"].get("phase", row["gate"])
            due.extend(self.availability.update(
                cfg["lights"], self.status, dt_util.now().timestamp(), policy.get("grace", 0), self.log,
                cfg.get("external_states", ()),
            ))
            if self.cancel:
                self.cancel()
            self.cancel = async_track_point_in_utc_time(
                self.hass, self.tick, dt_util.utc_from_timestamp(min(due + wake))
            )
            for k, r in self.status.items():
                fields = ("source", "gate", "level", "phase")
                if any(r[x] != previous.get(k, {}).get(x) for x in fields):
                    self.log.append(dict(at=ts, light=k, **{x: r[x] for x in fields}))
            for k, r in self.status.items():
                issues = r["checks"]["reasons"]
                if k in self.faults:
                    issues.append("error")
                r["checks"]["ready"] = not issues
            try:
                self.journal.record(self, ts, previous, op, key, value, old_inputs,
                                    targets if op in ("manual", "targets") else [])
            except Exception:
                self.journal.failure()
            self.last_cycle = dt_util.now()
            self.last_success = monotonic()
            self.duration = round((self.last_success - started) * 1000, 1)
            self.cycle_failed = False
            self.notify()

    async def _deliver(self, k, light, state, result, report, signature, target, deadline, params):
        """Recheck permission immediately before handoff. Never queue a second call per light."""
        bridge = light.get("bridge")
        def current():
            return (not self.stopped and not self.pausing and self.mode == "control"
                    and self.hass.is_running and self.cfg["lights"].get(k) == light
                    and engine.gate(light, self.brightness(k), self.read(light["guard"])) == "ready"
                    and self.sent.get(k, (None,))[0] == signature)
        try:
            if not current() or (bridge and self.read(light["contact"]) != signature[2]):
                self.sent.pop(k, None)
                report.update(phase="recalculating", sent=None, next=None)
                return
            async with asyncio.timeout(10):
                if bridge:
                    command = dict(seq=state["history"][k][0], sent=dt_util.now().timestamp(),
                                   level=round(target), fade=result["transition"],
                                   manual=light["manual"], end=deadline)
                    reply = await self.hass.services.async_call(
                        "rest_command", bridge, {"command": command}, blocking=True, return_response=True
                    )
                    if not current():
                        return
                    if not reply or reply.get("status") != 200:
                        self.delivery[k].update(error="bridge_error", phase="pending")
                        result["gate"] = "local_sync"
                        self.faults.add(k)
                        self.ack.pop(k, None)
                        return
                    self.ack[k] = signature
                else:
                    await self.hass.services.async_call(
                        k.split(".", 1)[0], "turn_on" if target else "turn_off", params, blocking=True
                    )
                if current():
                    self.faults.discard(k)
                    # Preserve a confirmation window after a slow service returns.
                    # An earlier wakeup will re-evaluate the actual light state.
                    remaining = self.sent[k][1]
                    delay = self.cfg.get("delivery", {}).get("delay", 5)
                    check_at = dt_util.now().timestamp() + delay
                    if check_at > remaining:
                        self.sent[k] = (signature, check_at)
                        self.delivery[k]["next"] = check_at
        except Exception as err:
            if current():
                self.delivery[k].update(error=type(err).__name__, phase="pending")
                self.faults.add(k)
                result["gate"] = "error"
            _LOGGER.exception("Unable to set %s", k)
        finally:
            self.inflight.pop(k, None)
