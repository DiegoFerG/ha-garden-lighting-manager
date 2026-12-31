"""Public summary and per-light decisions."""

from homeassistant.components.sensor import SensorDeviceClass, SensorEntity
from homeassistant.core import callback

from .engine import action_level, collection_members
from .manager_entity import ManagerEntity
from .public_data import catalog, snapshot
from .runtime import DOMAIN


async def async_setup_entry(hass, entry, async_add_entities):
    m = hass.data[DOMAIN][entry.entry_id]
    async_add_entities(
        [
            LightsOn(m),
            Overview(m, "overview", "Overview"),
            Catalog(m, "catalog", "Scene catalog"),
            LastCycle(m, "last_cycle", "Last cycle"),
            Duration(m, "cycle_duration", "Cycle duration"),
            Errors(m, "errors", "Errors"),
            *([EnergyTotal(m, "energy_total", "Energy"),
               *(EnergyPeriod(m, period, metric) for period in ("day", "week", "month", "year")
                 for metric in ("energy", "hours")),
               EnergyPeriod(m, "day", "power")] if hasattr(m, "energy") else []),
        ]
    )


class LastCycle(ManagerEntity, SensorEntity):
    _attr_device_class = SensorDeviceClass.TIMESTAMP

    @property
    def native_value(self):
        return self.manager.last_cycle


class Duration(ManagerEntity, SensorEntity):
    _attr_native_unit_of_measurement = "ms"
    _attr_icon = "mdi:timer-outline"

    @property
    def native_value(self):
        return self.manager.duration


class Errors(ManagerEntity, SensorEntity):
    _attr_icon = "mdi:alert-circle-outline"

    @property
    def native_value(self):
        return self.manager.errors

    @property
    def extra_state_attributes(self):
        return self.manager.availability.details


class LightsOn(SensorEntity):
    _attr_should_poll = False
    _attr_icon = "mdi:lightbulb-group"

    def __init__(self, m):
        self.manager = m
        self._attr_unique_id = f"{m.entry.entry_id}_on"
        self._attr_name = f"GLM {m.entry.title}"

    async def async_added_to_hass(self):
        self.manager.listeners.add(self.refresh)
        self.async_on_remove(lambda: self.manager.listeners.discard(self.refresh))

    @callback
    def refresh(self):
        self.async_write_ha_state()

    @property
    def native_value(self):
        levels = [
            x["actual"] for x in self.manager.status.values() if x["actual"] is not None
        ]
        return sum(x > 0 for x in levels) if levels else None

    @property
    def extra_state_attributes(self):
        status = self.manager.status
        cfg = self.manager.cfg
        sessions = self.manager.data["state"].get("sessions", {})
        return dict(
            entry_id=self.manager.entry.entry_id,
            glm_entry_name=self.manager.entry.title,
            mode=self.manager.mode,
            zones={k: v["name"] for k, v in self.manager.cfg.get("zones", {}).items()},
            groups={
                k: v["name"] for k, v in self.manager.cfg.get("groups", {}).items()
            },
            monitored=len(status),
            availability=self.manager.availability.details,
            healthy=self.manager.healthy,
            ready=self.manager.ready,
            calendar_errors=len(self.manager.agenda.failed),
            collections={
                axis: {k: v["members"] + sorted(collection_members(cfg, axis, k) - set(v["members"]))
                       for k, v in cfg.get(axis, {}).items()}
                for axis in ("zones", "groups")
            },
            zone_parents={k: v.get("parent", "") for k, v in cfg.get("zones", {}).items()},
            group_zones={k: v.get("zones", []) for k, v in cfg.get("groups", {}).items()},
            light_details={
                k: {
                    "profile": cfg["profiles"].get(light["profile"], {}).get("name"),
                    "manual": light["manual"],
                }
                for k, light in cfg["lights"].items()
            },
            active_actions={
                key: {
                    "name": cfg["effects"][key]["name"],
                    "icon": cfg["effects"][key].get("icon"),
                    "icon_color": cfg["effects"][key].get("icon_color"),
                    "end": session["end"],
                    "pending": [
                        k for k, row in status.items() if any(
                            c["id"] == key and c["reason"] in ("waiting_night", "condition_unknown")
                            for c in row.get("candidates", [])
                        )
                    ],
                    "members": [
                        k
                        for k in status
                        if action_level(cfg, cfg["effects"][key], k) >= 0
                        and k not in session.get("skip", [])
                    ],
                }
                for key, session in sessions.items()
                if key in cfg["effects"]
            },
            unknown_or_unavailable=[
                k for k, v in status.items() if v["actual"] is None
            ],
            recent_decisions=[
                {key: event.get(key) for key in ("at", "light", "level", "gate", "scene")}
                for event in getattr(getattr(self.manager, "journal", None), "rows", [])[-30:]
                if event.get("origin") == "decision" and event.get("light") in status
            ],
            decisions=status,
        )


class Overview(ManagerEntity, SensorEntity):
    _unrecorded_attributes = frozenset({"lights", "zones", "groups", "scenes"})

    @property
    def native_value(self):
        data = snapshot(self.manager)
        return "multiple" if data["multiple"] else (data["current"] or {}).get("id")

    @property
    def extra_state_attributes(self):
        return snapshot(self.manager)


class Catalog(ManagerEntity, SensorEntity):
    _unrecorded_attributes = frozenset({"scenes"})

    @callback
    def refresh(self):
        revision = self.manager.data["revision"]
        if getattr(self, "_revision", None) != revision:
            self._revision = revision
            super().refresh()

    @property
    def native_value(self):
        return sum(1 for _ in catalog(self.manager.cfg))

    @property
    def extra_state_attributes(self):
        return dict(schema_version=1, entry_id=self.manager.entry.entry_id,
                    scenes=list(catalog(self.manager.cfg)))


class EnergyTotal(ManagerEntity, SensorEntity):
    """Cumulative, deduplicated installation energy."""
    _attr_device_class = "energy"
    _attr_state_class = "total_increasing"
    _attr_native_unit_of_measurement = "kWh"

    async def async_added_to_hass(self):
        await super().async_added_to_hass()
        self.manager.energy.listeners.add(self.refresh)
        self.async_on_remove(lambda: self.manager.energy.listeners.discard(self.refresh))

    @property
    def available(self):
        meter = self.manager.energy
        return bool(self.manager.cfg.get("energy") and meter.summary and meter.summary["today"].get("valid"))

    @property
    def native_value(self):
        return round(self.manager.energy.ledger.data["total"], 7)

    @property
    def extra_state_attributes(self):
        return {"glm_energy_entry": self.manager.entry.entry_id, "summary": self.manager.energy.summary}


class EnergyPeriod(EnergyTotal):
    """Optional installation rollups from the same ledger as the panel."""

    _attr_entity_registry_enabled_default = False
    _attr_state_class = None

    def __init__(self, manager, period, metric):
        super().__init__(manager, f"{metric}_{period}", f"{metric.title()} {period}")
        self.period = period
        self.metric = metric
        self._attr_device_class = "duration" if metric == "hours" else metric
        self._attr_native_unit_of_measurement = {"energy": "kWh", "hours": "h", "power": "W"}[metric]
        if metric == "power":
            self._attr_state_class = "measurement"

    @property
    def available(self):
        return bool(self.manager.cfg.get("energy") and self.native_value is not None)

    @property
    def native_value(self):
        data = self.manager.energy.summary or {}
        if self.metric == "power":
            return data.get("watts")
        row = data.get("periods", {}).get(self.period, {})
        if self.metric == "hours":
            return row.get("hours")
        if row.get("valid"):
            return round(row["measured"] + row["estimated"], 7)
        return None

    @property
    def extra_state_attributes(self):
        data = self.manager.energy.summary or {}
        if self.metric == "power":
            return {"partial": data.get("partial", True)}
        return data.get("periods", {}).get(self.period, {})
