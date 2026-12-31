"""Local-day exceptions. Calendar content stays in memory."""

import asyncio
import logging
from datetime import date, datetime, time, timedelta
from re import fullmatch

_LOGGER = logging.getLogger(__name__)


def combine(op, values):
    """Three-valued groups shared by action and schedule conditions."""
    if op == "or":
        return True if True in values else None if None in values else False
    if op == "not":
        return False if True in values else None if None in values else True
    return False if False in values else None if None in values else True


def validate_group(node, depth=0):
    if not isinstance(node, dict) or "mode" in node or depth > 6:
        raise ValueError("Invalid group or too many nested groups")
    items = node.get("items")
    if (
        node.get("op") not in ("and", "or", "not")
        or not isinstance(items, list)
        or not items
    ):
        raise ValueError("Each condition group needs at least one rule")
    for child in items:
        if not isinstance(child, dict):
            raise ValueError("Schedule condition")
        mode = child.get("mode")
        if mode == "weekly":
            days = child.get("days")
            if (
                not isinstance(days, list)
                or not days
                or not all(type(n) is int and 0 <= n <= 6 for n in days)
                or len(set(days)) != len(days)
            ):
                raise ValueError("Weekdays")
        elif mode in ("calendar", "date"):
            if "items" in child:
                raise ValueError("Invalid condition")
            validate_leaf(child)
            if type(child.get("absent", False)) is not bool:
                raise ValueError("Calendar absence")
        elif mode is None:
            validate_group(child, depth + 1)
        else:
            raise ValueError("Unknown schedule condition")


def validate_exception(v):
    if type(v.get("priority")) is not int or not 1 <= v["priority"] <= 100:
        raise ValueError("Priority 1–100")
    if v["mode"] == "combined":
        validate_group(v.get("criteria"))
    else:
        validate_leaf(v)


def validate_leaf(v):
    if v["mode"] == "calendar":
        if (
            not fullmatch(r"calendar\.[a-z0-9_]+", v.get("calendar", ""))
            or v.get("match", "contains") not in ("contains","exact","prefix","suffix")
            or type(v.get("absent",False)) is not bool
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


def evaluate(node, day, agenda):
    if "mode" not in node:
        return combine(
            node["op"], [evaluate(child, day, agenda) for child in node["items"]]
        )
    if node["mode"] == "weekly":
        return day.weekday() in node["days"]
    if node["mode"] == "calendar" and node["calendar"] not in agenda:
        return None
    match = applies(node, day, agenda)
    if node["mode"] == "calendar":
        return match
    return not match if node.get("absent") else match


def applies(v, day, agenda):
    if v["mode"] == "combined":
        return evaluate(v["criteria"], day, agenda) is True
    if v["mode"] == "calendar":
        key = day + timedelta(days=int(v.get("eve", False)))
        needle = v.get("contains", "").strip().casefold()
        if v["calendar"] not in agenda:
            return False
        compare = {"contains": str.__contains__, "exact": str.__eq__,
                   "prefix": str.startswith, "suffix": str.endswith}[v.get("match","contains")]
        found = any(not needle or compare(title.casefold(), needle)
                    for title in agenda[v["calendar"]].get(key, ()))
        return not found if v.get("absent") else found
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
    def collect(node):
        mode = node.get("mode")
        if mode == "calendar":
            yield node["calendar"]
        elif mode == "combined":
            yield from collect(node["criteria"])
        elif mode is None:
            for child in node.get("items", []):
                yield from collect(child)

    return {
        key
        for p in cfg["profiles"].values()
        for v in p.get("variants", [])
        if v["enabled"] and v.get("mode") in ("calendar", "combined")
        for key in collect(v)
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

    async def refresh(self, hass, ids, now, span=20):
        async with self.lock:
            start = datetime.combine(now.date(), time.min, now.tzinfo) - timedelta(
                days=9
            )
            end = start + timedelta(days=span)

            async def fetch(key):
                if self.retry.get(key, 0) > now.timestamp():
                    return
                try:
                    state = hass.states.get(key)
                    if state and state.state in ("unknown", "unavailable"):
                        raise ValueError("Calendar unavailable")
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
