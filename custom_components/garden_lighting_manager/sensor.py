"""Public summary and per-light decisions."""

from homeassistant.components.sensor import SensorEntity
from homeassistant.core import callback

from .runtime import DOMAIN


async def async_setup_entry(hass, entry, async_add_entities):
    async_add_entities([LightsOn(hass.data[DOMAIN][entry.entry_id])])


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
        return dict(
            monitored=len(status),
            unknown_or_unavailable=[
                k for k, v in status.items() if v["actual"] is None
            ],
            decisions=status,
        )
