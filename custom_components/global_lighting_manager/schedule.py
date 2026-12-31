"""Build and cache astronomical calendars in local civil time."""

from datetime import timedelta
from functools import lru_cache

from astral import Observer, SunDirection
from astral.sun import elevation as solar_elevation
from astral.sun import sunrise, sunset, time_at_elevation

from .engine import timeline


@lru_cache(maxsize=4096)
def event(latitude, longitude, elevation, zone, day, kind, value):
    observer = Observer(latitude, longitude, elevation)
    try:
        if kind in ("sunrise", "sunset"):
            fn = sunrise if kind == "sunrise" else sunset
            return fn(observer, day, zone).timestamp() + 60 * value
        direction = SunDirection.RISING if kind == "ascending" else SunDirection.SETTING
        return time_at_elevation(observer, value, day, direction, zone).timestamp()
    except ValueError:
        return None


def build(cfg, now, location, agenda=None):
    def solar(day, kind, value):
        return event(*location, now.tzinfo, day, kind, value)

    return {k: timeline(v, now, solar, agenda) for k, v in cfg["profiles"].items()}


def expiry(level, now, events, location):
    candidates = []
    if level:
        candidates = [
            at
            for at, r in events
            if at > now.timestamp() and r["trigger"] == "time" and r["level"] == 0
        ]
    for i in range(3):
        at = event(*location, now.tzinfo, now.date() + timedelta(days=i), "sunrise", 0)
        if at and at > now.timestamp():
            candidates.append(at)
    return min(candidates, default=now.timestamp() + 86400)


def night_state(now, location, threshold, due):
    """Use the same astronomical crossings as profiles, including both directions."""
    try:
        # Past and future crossings anchor the state at the exact scheduled boundary.
        stamps = []
        for delta in (-1, 0, 1):
            day = now.date() + timedelta(days=delta)
            for kind in ("ascending", "descending"):
                at = event(*location, now.tzinfo, day, kind, threshold)
                if at is not None:
                    stamps.append((at, kind == "descending"))
        ts = now.timestamp()
        future = [at for at, _ in stamps if at > ts]
        if future:
            due.append(min(future))
        past = [(at, dark) for at, dark in stamps if at <= ts]
        if past:
            return max(past)[1]
        # At polar latitudes there may be no crossing. Evaluate the sun directly.
        return solar_elevation(Observer(*location), now) <= threshold
    except (TypeError, ValueError, OverflowError, OSError):
        # Unknown astronomy must not apply a conditioned target.
        return None


def application_states(cfg, state, now, location, due):
    states = {}
    cache = {}
    for eid in state.get("sessions", {}):
        rule = cfg["effects"][eid].get("application")
        if rule is not None:
            threshold = rule["elevation"]
            if threshold not in cache:
                cache[threshold] = night_state(now, location, threshold, due)
            states[eid] = cache[threshold]
    return states
