"""Engine liveness and readiness to start control."""

from homeassistant.components.binary_sensor import BinarySensorEntity

from .manager_entity import ManagerEntity
from .runtime import DOMAIN


async def async_setup_entry(hass, entry, async_add_entities):
    manager = hass.data[DOMAIN][entry.entry_id]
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
