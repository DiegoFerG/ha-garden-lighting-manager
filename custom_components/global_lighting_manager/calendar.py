"""Optional read-only calendar per installation."""

from datetime import datetime, timedelta

from homeassistant.components.calendar import CalendarEntity, CalendarEvent
from homeassistant.util import dt as dt_util

from .forecast import forecast
from .runtime import DOMAIN


async def async_setup_entry(hass, entry, async_add_entities):
    async_add_entities([SceneCalendar(hass.data[DOMAIN][entry.entry_id])])


class SceneCalendar(CalendarEntity):
    _attr_entity_registry_enabled_default = False
    _attr_should_poll = True
    _event = None

    def __init__(self, manager):
        self.manager = manager
        self._attr_unique_id = manager.entry.entry_id + "_forecast"
        self._attr_name = "GLM " + manager.entry.title

    @property
    def event(self):
        return self._event

    async def async_update(self):
        now = dt_util.now()
        events = await self.async_get_events(
            self.hass,
            now.replace(hour=0, minute=0, second=0, microsecond=0),
            now + timedelta(days=1),
        )
        self._event = next(
            (e for e in events if e.end.timestamp() > now.timestamp()), None
        )

    async def async_get_events(self, hass, start_date, end_date):
        start, end = map(dt_util.as_local, (start_date, end_date))
        data = await forecast(self.manager, start, end)

        def local(ts):
            return datetime.fromtimestamp(ts, start.tzinfo)

        return [
            CalendarEvent(
                start=local(r["start"]),
                end=local(r["end"]),
                summary=("⚠ " if r["uncertain"] else "")
                + f"{r['scene']} · {r['level']} %",
                description=" · ".join(
                    [
                        r["profile"],
                        r["program"] or "Predeterminada",
                        r["origin"],
                        ", ".join(r["lights"]),
                    ]
                ),
            )
            for r in data["rows"]
        ]
