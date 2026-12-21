"""One serialized runtime per configuration entry."""

import asyncio
import logging
from collections import deque
from copy import deepcopy

from homeassistant.core import callback
from homeassistant.helpers.event import (
    async_track_point_in_utc_time,
    async_track_state_change_event,
)
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from . import engine
from .exceptions import Agenda
from .exceptions import calendars as calendar_ids
from .schedule import build, expiry

DOMAIN = "garden_lighting_manager"
_LOGGER = logging.getLogger(__name__)


class Manager:
    def __init__(self, hass, entry):
        self.hass = hass
        self.entry = entry
        self.store = Store(hass, 1, f"{DOMAIN}.{entry.entry_id}")
        self.lock = hass.data.setdefault("_glm_lock", asyncio.Lock())
        self.status = {}
        self.listeners = set()
        self.reports = {}
        self.agenda = Agenda()
        self.log = deque(maxlen=150)
        self.sent = {}
        self.ack = {}
        self.unsubscribe = self.cancel = None
        self.stopped = False
        self.pending = False

    async def load(self):
        data = await self.store.async_load()
        if data is None:
            data = dict(
                cfg=engine.initial(self.entry.data["lights"]), state={}, revision=0
            )
        self.data = data
        engine.validate(self.cfg)
        self.watch()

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
        return max(1, round((s.attributes.get("brightness") or 255) * 100 / 255))

    @callback
    def changed(self, event):
        self.agenda.retry.pop(event.data["entity_id"], None)
        if event.data["entity_id"] in self.monitored or any(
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

    async def run(self, op="tick", key=None, value=None):
        if self.stopped:
            return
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
            candidate = deepcopy(self.data)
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
                self.sent.clear()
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
            if op == "manual":
                l = cfg["lights"][key]
                state.setdefault("ordered", {})[key] = ts
                end = expiry(value, now, calendars.get(l["profile"], []), self.location)
                if not l["enabled"] or not l["profile"]:
                    if value is not None:
                        hold[key] = value
                    value = None
                engine.manual(state, key, value, end)
            if op == "save":
                for k, l in cfg["lights"].items():
                    if l["live"] and not self.cfg["lights"].get(k, {}).get("live"):
                        engine.check(
                            not state["sessions"],
                            "Stop sessions before enabling control",
                        )
                        if not l.get("contact"):
                            state["manual"].pop(k, None)
                        if not l["enabled"] or not l["profile"]:
                            current = self.brightness(k)
                            engine.check(current is not None, "unknown current output")
                            hold[k] = current
            if candidate != self.data:
                await self.store.async_save(candidate)
                self.data = candidate
                if op == "save":
                    self.watch()
                    ids = calendar_ids(cfg)
                    self.agenda.failed.intersection_update(ids)
                    for removed in self.agenda.retry.keys() - ids:
                        self.agenda.days.pop(removed, None)
                        self.agenda.retry.pop(removed, None)
            self.reports = reports
            for group in ("sessions", "manual"):
                due.extend(s["end"] for s in state[group].values() if s["end"] > ts)
            previous = self.status
            self.status = {}
            for k, l in cfg["lights"].items():
                events = calendars.get(l["profile"], [])
                result = engine.resolve(cfg, state, k, events, ts)
                self.status[k] = result
                if result["upcoming"]:
                    due.append(result["upcoming"][0])
                actual = self.brightness(k)
                authority = self.read(l["guard"])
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
                if mode != "ready":
                    self.sent.pop(k, None)
                    self.ack.pop(k, None)
                    continue
                target = result["level"]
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
                if target is None or (actual == target and not arm):
                    if target is not None and self.sent.get(k, (None,))[0] != signature:
                        self.sent.pop(k, None)
                    continue
                if self.stopped:
                    return
                if min(due) <= dt_util.now().timestamp():
                    result["gate"] = "recalculating"
                    continue
                if not self.hass.is_running:
                    result["gate"] = "starting"
                    continue
                last, until = self.sent.get(k, (None, 0))
                if last == signature and ts < until:
                    continue
                params = {"entity_id": k}
                entity = self.hass.states.get(k)
                colors = entity.attributes.get("supported_color_modes", [])
                if target and target < 100 and set(colors or []) == {"onoff"}:
                    result["gate"] = "not_dimmable"
                    continue
                if target and set(colors or []) != {"onoff"}:
                    params["brightness_pct"] = round(target)
                if entity.attributes.get("supported_features", 0) & 32:
                    params["transition"] = result["transition"]
                self.sent[k] = (signature, ts + max(5, result["transition"] + 2))
                try:
                    async with asyncio.timeout(10):
                        if bridge:
                            command = dict(
                                seq=state["history"][k][0],
                                sent=dt_util.now().timestamp(),
                                level=round(target),
                                fade=result["transition"],
                                manual=l["manual"],
                                end=deadline,
                            )
                            reply = await self.hass.services.async_call(
                                "rest_command",
                                bridge,
                                {"command": command},
                                blocking=True,
                                return_response=True,
                            )
                            if not reply or reply.get("status") != 200:
                                result["gate"] = "local_sync"
                                self.ack.pop(k, None)
                            else:
                                self.ack[k] = signature
                            continue
                        await self.hass.services.async_call(
                            "light",
                            "turn_on" if target else "turn_off",
                            params,
                            blocking=True,
                        )
                except Exception:
                    result["gate"] = "error"
                    _LOGGER.exception("Unable to set %s", k)
            if self.stopped:
                return
            if self.cancel:
                self.cancel()
            self.cancel = async_track_point_in_utc_time(
                self.hass, self.tick, dt_util.utc_from_timestamp(min(due))
            )
            for k, r in self.status.items():
                fields = ("source", "gate", "level")
                if any(r[x] != previous.get(k, {}).get(x) for x in fields):
                    self.log.append(dict(at=ts, light=k, **{x: r[x] for x in fields}))
            for listener in tuple(self.listeners):
                listener()
