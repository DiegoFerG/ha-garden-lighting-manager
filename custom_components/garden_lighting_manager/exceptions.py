"""Local-day exceptions. Calendar content stays in memory."""

import asyncio
import logging
from datetime import date, datetime, time, timedelta
from re import fullmatch

_LOGGER = logging.getLogger(__name__)


def validate_exception(v):
    if type(v.get("priority")) is not int or not 1 <= v["priority"] <= 100:
        raise ValueError("Priority 1–100")
    if v["mode"] == "calendar":
        if (
            not fullmatch(r"calendar\.[a-z0-9_]+", v.get("calendar", ""))
            or not isinstance(v.get("contains", ""), str)
            or type(v.get("eve", False)) is not bool
        ):
            raise ValueError("Calendar")
    elif v["mode"] == "date":
        for value in (v.get("start"), v.get("until") or v.get("start")):
            if not isinstance(value, str) or not fullmatch(
                r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value
            ):
                raise ValueError("YYYY-MM-DD")
        start = date.fromisoformat(v["start"])
        end = date.fromisoformat(v.get("until") or v["start"])
        if type(v.get("annual", False)) is not bool or (
            not v.get("annual") and end < start
        ):
            raise ValueError("Date range")
    else:
        raise ValueError("Schedule type")


def applies(v, day, agenda):
    if v["mode"] == "calendar":
        key = day + timedelta(days=int(v.get("eve", False)))
        needle = v.get("contains", "").strip().casefold()
        return any(
            needle in title for title in agenda.get(v["calendar"], {}).get(key, ())
        )
    a, b = v["start"], v.get("until") or v["start"]
    d = day.isoformat()
    if v.get("annual"):
        a, b, d = a[5:], b[5:], d[5:]
    return a <= d <= b if a <= b else d >= a or d <= b


def program_for(profile, day, agenda):
    selected = profile
    priority = -1
    for v in profile.get("variants", []):
        if not v["enabled"]:
            continue
        if v.get("mode", "weekly") == "weekly":
            if priority < 0 and day.weekday() in v["days"]:
                selected, priority = v, 0
        elif v["priority"] > priority and applies(v, day, agenda):
            selected, priority = v, v["priority"]
    return selected


def calendars(cfg):
    return {
        v["calendar"]
        for p in cfg["profiles"].values()
        for v in p.get("variants", [])
        if v["enabled"] and v.get("mode") == "calendar"
    }


def index_events(events, start, end):
    def local(value):
        stamp = datetime.fromisoformat(value)
        return (
            stamp.astimezone(start.tzinfo)
            if stamp.tzinfo
            else stamp.replace(tzinfo=start.tzinfo)
        )

    days = {}
    for event in events:
        a, b = local(event["start"]), local(event["end"])
        cursor = max(a.date(), start.date())
        while (
            cursor < end.date() and datetime.combine(cursor, time.min, start.tzinfo) < b
        ):
            days.setdefault(cursor, []).append((event.get("summary") or "").casefold())
            cursor += timedelta(days=1)
    return days


class Agenda:
    def __init__(self):
        self.days = {}
        self.retry = {}
        self.failed = set()
        self.lock = asyncio.Lock()

    async def refresh(self, hass, ids, now):
        async with self.lock:
            start = datetime.combine(now.date(), time.min, now.tzinfo) - timedelta(
                days=9
            )
            end = start + timedelta(days=20)

            async def fetch(key):
                if self.retry.get(key, 0) > now.timestamp():
                    return
                try:
                    async with asyncio.timeout(5):
                        response = await hass.services.async_call(
                            "calendar",
                            "get_events",
                            {
                                "entity_id": key,
                                "start_date_time": start.isoformat(),
                                "end_date_time": end.isoformat(),
                            },
                            blocking=True,
                            return_response=True,
                        )
                    self.days[key] = index_events(response[key]["events"], start, end)
                    self.failed.discard(key)
                    self.retry[key] = now.timestamp() + 900
                except Exception:
                    if key not in self.failed:
                        _LOGGER.warning("Calendar unavailable: %s", key)
                    self.failed.add(key)
                    self.retry[key] = now.timestamp() + 60
                    self.days.pop(key, None)

            await asyncio.gather(*(fetch(key) for key in ids))
