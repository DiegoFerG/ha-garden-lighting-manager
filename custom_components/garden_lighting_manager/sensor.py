"""Observe light states without issuing service calls."""

from homeassistant.components.sensor import SensorEntity
from homeassistant.core import callback
from homeassistant.helpers.event import async_track_state_change_event


async def async_setup_entry(hass, entry, async_add_entities):
    async_add_entities([LightsOn(entry)])


class LightsOn(SensorEntity):
    """Count active lights, reporting missing data separately."""

    _attr_should_poll = False
    _attr_icon = "mdi:lightbulb-group"

    def __init__(self, entry):
        self._attr_unique_id = f"{entry.entry_id}_on"
        self._attr_name = f"GLM {entry.title}"
        self._lights = tuple(dict.fromkeys(entry.data["lights"]))

    async def async_added_to_hass(self):
        self.async_on_remove(
            async_track_state_change_event(self.hass, self._lights, self._changed)
        )
        self._refresh()

    @callback
    def _changed(self, event):
        self._refresh()
        self.async_write_ha_state()

    @callback
    def _refresh(self):
        states = {key: self.hass.states.get(key) for key in self._lights}
        missing = [key for key, s in states.items()
                   if s is None or s.state not in ("on", "off")]
        self._attr_native_value = sum(
            1 for s in states.values() if s is not None and s.state == "on"
        ) if len(missing) < len(states) else None
        self._attr_extra_state_attributes = {
            "monitored": len(states), "unknown_or_unavailable": missing
        }
