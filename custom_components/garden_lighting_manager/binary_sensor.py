"""Engine liveness and readiness to start control."""

from homeassistant.components.binary_sensor import BinarySensorEntity
from homeassistant.core import callback

from .manager_entity import ManagerEntity
from .runtime import DOMAIN


async def async_setup_entry(hass, entry, async_add_entities):
    manager = hass.data[DOMAIN][entry.entry_id]
    if hasattr(manager, "energy"):
        known = set()

        @callback
        def discover():
            new = set(manager.energy.ledger.live) - known
            if new:
                known.update(new)
                async_add_entities([Anomaly(manager, k) for k in sorted(new)])

        manager.energy.listeners.add(discover)
        entry.async_on_unload(lambda: manager.energy.listeners.discard(discover))
        discover()
    async_add_entities(
        [Healthy(manager, "healthy", "Healthy"), Ready(manager, "ready", "Ready")]
    )


class Healthy(ManagerEntity, BinarySensorEntity):
    _attr_icon = "mdi:heart-pulse"

    @property
    def is_on(self):
        return self.manager.healthy


class Ready(ManagerEntity, BinarySensorEntity):
    _attr_icon = "mdi:clipboard-check-outline"

    @property
    def is_on(self):
        return self.manager.ready


class Anomaly(ManagerEntity, BinarySensorEntity):
    _attr_device_class = "problem"

    def __init__(self, manager, key):
        super().__init__(manager, "consumption_"+key, key+" consumption anomaly")
        self.key = key

    async def async_added_to_hass(self):
        await super().async_added_to_hass()
        self.manager.energy.listeners.add(self.refresh)
        self.async_on_remove(lambda: self.manager.energy.listeners.discard(self.refresh))

    @property
    def extra_state_attributes(self):
        return self.manager.energy.ledger.live.get(self.key, {})

    @property
    def available(self):
        return bool(self.manager.cfg.get("energy") and not self.manager.energy.error
                    and self.extra_state_attributes.get("reason") not in
                    (None, "missing", "offline", "disabled", "shared"))

    @property
    def is_on(self):
        return self.extra_state_attributes.get("alarm", False)
