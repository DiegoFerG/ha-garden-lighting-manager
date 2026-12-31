"""Small independent decision journal. Storage failures never disarm the controller."""

import logging

from homeassistant.helpers.storage import Store

from .engine import action_level, collection_members, targets

_LOGGER = logging.getLogger(__name__)


class Journal:
    def __init__(self, hass, key):
        self.store = Store(hass, 1, key + ".journal")
        self.rows = []
        self.pending = False
        self.error = False

    async def load(self):
        try:
            rows = await self.store.async_load()
            if isinstance(rows, list):
                self.rows = [
                    r
                    for r in rows[-3000:]
                    if isinstance(r, dict) and isinstance(r.get("at"), (float, int))
                ]
        except Exception:
            self.failure()

    def failure(self):
        if not self.error:
            _LOGGER.warning("GLM journal unavailable", exc_info=True)
        self.error = True

    def snapshot(self):
        self.pending = False
        return list(self.rows)

    def update(self, cfg, ts, additions):
        policy = cfg.get("journal", {})
        cutoff = ts - policy.get("days", 14) * 86400
        limit = policy.get("limit", 500)
        if (
            not additions
            and len(self.rows) <= limit
            and (not self.rows or self.rows[0]["at"] >= cutoff)
        ):
            return
        self.rows = [r for r in (self.rows + additions)[-limit:] if r["at"] >= cutoff]
        if not self.pending:
            try:
                self.pending = True
                self.store.async_delay_save(self.snapshot, 3)
            except Exception:
                self.pending = False
                self.failure()

    async def flush(self, clear=False):
        if self.pending or clear:
            try:
                await self.store.async_save([] if clear else list(self.rows))
                self.pending = False
                self.error = False
                if clear:
                    self.rows.clear()
            except Exception:
                self.failure()
                if clear:
                    raise ValueError("journal_clear") from None

    def record(self, manager, ts, previous, op, key, value, old_inputs, requested):
        cfg = manager.cfg
        events = []

        def add(origin, result, light=None, action=None, **fields):
            zones = [
                k for k in cfg.get("zones", {}) if light in collection_members(cfg, "zones", k)
            ]
            events.append(
                dict(
                    at=ts,
                    origin=origin,
                    result=result,
                    light=light,
                    zones=zones,
                    action=action,
                    **fields,
                )
            )

        if op == "save":
            add("config", "saved", revision=manager.data["revision"])
        if op == "mode":
            add("mode", key)
        if op == "session":
            add("session", "start" if value else "stop", action=key)
        for light in requested:
            add("manual", "requested", light, level=value)
        for b in cfg.get("inputs", []):
            report = manager.input_reports.get(b["id"])
            if report and old_inputs.get(b["id"]) is not report:
                eid = (
                    b.get("effect")
                    if b["command"] in ("start", "stop", "toggle_action")
                    else None
                )
                keys = (
                    [
                        k
                        for k in cfg["lights"]
                        if action_level(cfg, cfg["effects"][eid], k) >= 0
                    ]
                    if eid
                    else targets(cfg, {b["axis"]: b["target"]})
                )
                for light in keys or [None]:
                    add(
                        "input",
                        report["result"],
                        light,
                        eid,
                        binding=b["id"],
                        command=b["command"],
                    )
        for light, row in manager.status.items():
            prior = previous.get(light, {})
            action = row["source"] if row["source"] in cfg["effects"] else None
            details = dict(
                level=row["level"],
                actual=row["actual"],
                scene=row.get("scene_id"),
                program=row.get("program"),
                gate=row["gate"],
                source=row["source"],
            )
            if any(
                row.get(k) != prior.get(k)
                for k in (
                    "scene_id",
                    "program",
                    "scene_start",
                    "source",
                    "level",
                    "authority",
                    "gate",
                )
            ):
                add("decision", row["gate"], light, action, **details)
            delivery = row["delivery"]
            if delivery.get("sent") and delivery["sent"] != prior.get(
                "delivery", {}
            ).get("sent"):
                add("delivery", "sent", light, action, **details)
            if row["phase"] != prior.get("phase") and row["phase"] != row["gate"]:
                add("delivery", row["phase"], light, action, **details)
        self.update(cfg, ts, events)
