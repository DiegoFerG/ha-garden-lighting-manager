"""Common lifecycle for per-installation controls and health entities."""

from homeassistant.core import callback


class ManagerEntity:
    _attr_should_poll = False

    def __init__(self, manager, key, label):
        self.manager = manager
        self._attr_unique_id = f"{manager.entry.entry_id}_{key}"
        self._attr_name = f"GLM {manager.entry.title} {label}"

    async def async_added_to_hass(self):
        await super().async_added_to_hass()
        self.manager.listeners.add(self.refresh)
        self.async_on_remove(lambda: self.manager.listeners.discard(self.refresh))

    @callback
    def refresh(self):
        self.async_write_ha_state()
