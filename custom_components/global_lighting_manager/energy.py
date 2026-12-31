"""Read-only energy accounting. Times are local dates and elapsed UTC seconds."""

from collections import defaultdict
from datetime import date, datetime, time, timedelta
from math import isfinite
from statistics import median

from .engine import collection_members

UNITS = {"W": 1, "kW": 1000, "Wh": 0.001, "kWh": 1}


def reading(state, units):
    if state is None or state.attributes.get("glm_energy_entry"):
        return None
    unit = state.attributes.get("unit_of_measurement")
    if unit not in units:
        return None
    try:
        n = float(state.state) * UNITS[unit]
    except (ValueError, TypeError):
        return None
    return n if isfinite(n) and n >= 0 else None


def collect(manager, registry):
    """Auto-map only unambiguous single-light devices. Keep missing source IDs."""
    hass = manager.hass
    cfg = manager.cfg

    def device(key):
        return getattr(registry.async_get(key), "device_id", None)

    candidates = defaultdict(list)
    for s in hass.states.async_all("sensor"):
        unit = s.attributes.get("unit_of_measurement")
        if s.attributes.get("glm_energy_entry") or unit not in UNITS:
            continue
        if unit.endswith("Wh") and s.attributes.get("state_class") not in (
            "total_increasing",
            "total",
        ):
            continue
        dev = device(s.entity_id)
        if dev:
            candidates[dev, "energy" if unit.endswith("Wh") else "power"].append(
                s.entity_id
            )
    rows = {}
    for key, light in cfg["lights"].items():
        settings = light.get("meter", {})
        state = hass.states.get(key)
        dev = device(key)

        def source(kind):
            explicit = settings.get(kind)
            if explicit == "none":
                return None
            options = candidates[dev, kind]
            return explicit or (options[0] if len(options) == 1 else None)

        power, energy = source("power"), source("energy")
        watts = reading(hass.states.get(power), ("W", "kW")) if power else None
        if not power and not settings.get("power") and state:
            val = state.attributes.get(
                "power_w", state.attributes.get("current_power_w")
            )
            if type(val) in (float, int) and isfinite(val) and val >= 0:
                watts, power = val, key
        kwh = reading(hass.states.get(energy), ("Wh", "kWh")) if energy else None
        status = manager.status.get(key, {})
        until = (status.get("delivery") or {}).get("fade_end") or 0
        groups = [
            axis + "/" + i
            for axis in ("zones", "groups")
            for i in cfg.get(axis, {})
            if key in collection_members(cfg, axis, i)
        ]
        if light["enabled"] and light["profile"]:
            groups.append("profiles/" + light["profile"])
        rows[key] = dict(
            power=power,
            energy=energy,
            w=watts,
            kwh=kwh,
            level=manager.brightness(key),
            on=state.state == "on" if state and state.state in ("on", "off") else None,
            scopes=sorted(groups),
            until=until,
            settings=settings,
        )
    return rows


def periods(now):
    today = now.date()
    month = today.replace(day=1)
    year = month.replace(month=1)
    week = today - timedelta(days=today.weekday())
    return {
        "day": (today, today - timedelta(days=1)),
        "week": (week, week - timedelta(days=7)),
        "month": (month, (month - timedelta(days=1)).replace(day=1)),
        "year": (year, year.replace(year=year.year - 1)),
    }


class Ledger:
    def __init__(self, data=None):
        self.data = data or {"days": {}, "events": [], "curves": {}, "total": 0}
        self.prev = {}
        self.last = None
        self.pending = {}
        self.live = {}
        self.watts = None

    def detect(self, key, row, ts, shared):
        cfg = row["settings"]
        level, w = row["level"], row["w"]
        prev = self.prev.get(key, {})
        curve = self.data["curves"].setdefault(key, {})
        if curve.get("source") != row["power"]:
            curve.clear()
            curve["source"] = row["power"]
        status = dict(
            w=w,
            level=level,
            power=row["power"],
            energy=row["energy"],
            muted=cfg.get("mute", False),
            expected=None,
        )
        reason = "normal"
        if not cfg.get("alerts"):
            reason = "disabled"
        elif shared:
            reason = "shared"
        elif level is None:
            reason = "offline"
        elif w is None:
            reason = "missing"
        elif (
            prev.get("level") != level
            or row["until"] > ts
            or prev.get("power") != row["power"]
        ):
            reason = "transition"
        elif level == 0:
            reason = "off"
        else:
            samples = curve.setdefault(str(level), [])
            expected = median(samples) if len(samples) >= 5 else None
            status["expected"] = expected
            if w < cfg.get("floor", 0.1):
                reason = "low"
            elif expected is not None and abs(w - expected) > max(
                0.05, expected * cfg.get("tolerance", 35) / 100
            ):
                reason = "deviation"
            else:
                samples.append(w)
                del samples[:-21]
                if expected is None:
                    reason = "learning"
        if reason in ("low", "deviation"):
            sig = (
                reason,
                level,
                row["power"],
                {k: v for k, v in cfg.items() if k != "mute"},
            )
            old, start, reported = self.pending.get(key, (None, ts, False))
            if old != sig:
                start, reported = ts, False
            if ts - start < cfg.get("seconds", 120):
                reason = "pending"
            elif not reported:
                self.data["events"].insert(
                    0, dict(status, key=key, at=ts, reason=reason)
                )
                del self.data["events"][200:]
                reported = True
            self.pending[key] = (sig, start, reported)
        else:
            self.pending.pop(key, None)
        return dict(
            status,
            reason=reason,
            alarm=reason in ("low", "deviation") and not status["muted"],
        )

    def sample(self, now, rows):
        ts = now.timestamp()
        elapsed = ts - self.last if self.last is not None else 0
        if not 0 < elapsed <= 90:
            self.prev = {}
            self.pending.clear()
            elapsed = 0
        for key in self.pending.keys() - rows.keys():
            self.pending.pop(key)
        powers = defaultdict(list)
        meters = defaultdict(list)
        for k, r in rows.items():
            if r["power"]:
                powers[r["power"]].append(k)
        for k, r in rows.items():
            # Never integrate one common power source in addition to its energy meters.
            src = r["energy"] or r["power"]
            if not r["energy"] and any(
                rows[i]["energy"] for i in powers.get(r["power"], [])
            ):
                src = None
            meters[src or k].append(k)
        self.watts = (
            sum(
                rows[ids[0]]["w"]
                for ids in powers.values()
                if rows[ids[0]]["w"] is not None
            )
            if any(r["w"] is not None for r in rows.values())
            else None
        )
        self.live = {
            k: self.detect(k, r, ts, len(powers.get(r["power"], [])) > 1)
            for k, r in rows.items()
        }
        days = self.data["days"]
        cutoff = (now.date() - timedelta(days=732)).isoformat()
        for d in list(days):
            if d < cutoff:
                del days[d]
        midnight = datetime.combine(now.date(), time.min, tzinfo=now.tzinfo).timestamp()
        portions = [(now.date(), min(elapsed, ts - midnight))]
        if elapsed > ts - midnight:
            portions.append((now.date() - timedelta(days=1), elapsed - (ts - midnight)))
        # Each scope can use a meter only when it contains every member.
        # Index by light instead of scanning all meters for each scope.
        by_light = {k: src for src, ids in meters.items() for k in ids}
        for day, dt in portions:
            if dt <= 0:
                continue
            bucket = days.setdefault(day.isoformat(), {})
            groups = defaultdict(set)
            for k, r in rows.items():
                for group in ["all", k, *r["scopes"]]:
                    groups[group].add(k)
            for group, keys in groups.items():
                rec = bucket.setdefault(
                    group,
                    dict(
                        measured=0,
                        estimated=0,
                        hours=0,
                        valid=0,
                        missing=0,
                        unknown=0,
                        seconds=0,
                    ),
                )
                rec["seconds"] += dt
                rec["possible"] = rec.get("possible", 0) + dt * len(keys)
                for key in keys:
                    on = self.prev.get(key, {}).get("on")
                    if on is None or rows[key]["on"] is None:
                        rec["unknown"] += dt
                    elif on:
                        rec["hours"] += dt / 3600
                for src in {by_light[k] for k in keys}:
                    ids = meters[src]
                    k = ids[0]
                    r = rows[k]
                    old = self.prev.get(k, {})
                    amount = None
                    mode = "measured" if r["energy"] else "estimated"
                    if keys.issuperset(ids) and all(
                        self.prev.get(i, {}).get("scopes") == rows[i]["scopes"]
                        for i in ids
                    ):
                        if r["energy"] and old.get("energy") == src:
                            a, b = old["kwh"], r["kwh"]
                            if a is not None and b is not None and b >= a:
                                amount = (b - a) * dt / elapsed
                        elif (
                            not r["energy"]
                            and r["power"] == src
                            and old.get("power") == src
                            and not old.get("energy")
                        ):
                            if old["w"] is not None and r["w"] is not None:
                                amount = old["w"] * dt / 3600000
                    if amount is None:
                        rec["missing"] += dt
                    else:
                        rec[mode] += amount
                        rec[mode + "Time"] = rec.get(mode + "Time", 0) + dt
                        rec["valid"] += dt
                        if group == "all":
                            self.data["total"] += amount
        self.prev = rows
        self.last = ts

    def pause(self):
        """Keep historical data but invalidate all instantaneous measurements."""
        self.prev = {}
        self.pending.clear()
        self.live.clear()
        self.watts = None
        self.last = None

    def totals(self, now):
        """Use daily installation counters, never sum overlapping scopes."""
        end = now.timestamp()
        if self.last and 0 <= end - self.last <= 35:
            end = self.last
        result = {}
        for name, (start, _) in periods(now).items():
            since = datetime.combine(start, time.min, tzinfo=now.tzinfo).timestamp()
            total = defaultdict(float)
            for stamp, groups in self.data["days"].items():
                if str(start) <= stamp <= str(now.date()):
                    for key, value in groups.get("all", {}).items():
                        total[key] += value
            total["partial"] = bool(total["missing"] or total["unknown"]
                                    or total["seconds"] + 1 < end - since)
            result[name] = dict(total, start=str(start))
        return result

    def report(self, now, period="day"):
        start, previous = periods(now)[period]
        # Compare coverage to the last completed sample between normal ticks.
        end_ts = now.timestamp()
        if self.last and 0 <= end_ts - self.last <= 35:
            end_ts = self.last

        def aggregate(a, b):
            out = {}
            for stamp, groups in self.data["days"].items():
                if a.isoformat() <= stamp < b.isoformat():
                    for group, rec in groups.items():
                        total = out.setdefault(group, defaultdict(float))
                        for k, n in rec.items():
                            total[k] += n
            end = min(
                end_ts,
                datetime.combine(b, time.min, tzinfo=now.tzinfo).timestamp(),
            )
            expected = (
                end - datetime.combine(a, time.min, tzinfo=now.tzinfo).timestamp()
            )
            for row in out.values():
                row["partial"] = bool(
                    row["missing"] or row["unknown"] or row["seconds"] + 1 < expected
                )
            return {k: dict(v) for k, v in out.items()}

        def daily(d, rec):
            a = date.fromisoformat(d)
            end = min(
                end_ts,
                datetime.combine(
                    a + timedelta(days=1), time.min, tzinfo=now.tzinfo
                ).timestamp(),
            )
            expected = (
                end - datetime.combine(a, time.min, tzinfo=now.tzinfo).timestamp()
            )
            return dict(
                rec,
                partial=bool(
                    rec["missing"] or rec["unknown"] or rec["seconds"] + 1 < expected
                ),
            )

        return dict(
            current=aggregate(start, now.date() + timedelta(days=1)),
            previous=aggregate(previous, start),
            start=str(start),
            prior=str(previous),
            trend={
                d: daily(d, r["all"])
                for d, r in sorted(self.data["days"].items())
                if "all" in r and d >= str(min(start, now.date() - timedelta(days=13)))
            },
            sampled=self.last,
            live=self.live,
            watts=self.watts,
            events=self.data["events"],
        )


class Monitor:
    """Isolate telemetry from the control loop and its locks."""

    def __init__(self, manager):
        from homeassistant.helpers.storage import Store

        self.manager = manager
        self.store = Store(
            manager.hass,
            1,
            "global_lighting_manager." + manager.entry.entry_id + ".energy",
        )
        self.listeners = set()
        self.ledger = Ledger()
        self.error = False
        self.next_save = 0
        self.loaded = False
        self.dirty = False
        self.summary = None

    async def load(self):
        import logging

        try:
            self.ledger = Ledger(await self.store.async_load())
            self.loaded = True
        except Exception:
            self.error = True
            logging.getLogger(__name__).exception("GLM energy data could not be loaded")

    def report(self, period):
        from homeassistant.util import dt as dt_util

        if self.error:
            return {"error": True}
        report = self.ledger.report(dt_util.now(), period)
        report["enabled"] = bool(self.manager.cfg.get("energy"))
        if not report["enabled"]:
            report.update(watts=None, live={}, sampled=None)
        return report

    def update(self, now):
        import logging

        from homeassistant.helpers import entity_registry as er
        from homeassistant.util import dt as dt_util

        if not self.loaded:
            return
        try:
            if self.manager.cfg.get("energy"):
                now = dt_util.as_local(now)
                self.ledger.sample(
                    now, collect(self.manager, er.async_get(self.manager.hass))
                )
                self.dirty = True
                if now.timestamp() >= self.next_save:
                    self.store.async_delay_save(lambda: self.ledger.data, 10)
                    self.next_save = now.timestamp() + 300
                row = dict(
                    self.ledger.data["days"]
                    .get(now.date().isoformat(), {})
                    .get("all", {})
                )
                start = datetime.combine(
                    now.date(), time.min, tzinfo=now.tzinfo
                ).timestamp()
                row["partial"] = bool(
                    row.get("missing")
                    or row.get("unknown")
                    or row.get("seconds", 0) + 1 < now.timestamp() - start
                )
                self.summary = dict(
                    sampled=self.ledger.last,
                    watts=self.ledger.watts,
                    today=row,
                    periods=self.ledger.totals(now),
                    alerts=sum(v["alarm"] for v in self.ledger.live.values()),
                    partial=any(v["w"] is None for v in self.ledger.live.values()),
                )
            elif self.summary is not None:
                self.summary = None
                self.ledger.pause()
            else:
                return
            self.error = False
        except Exception:
            self.error = True
            self.ledger.pause()
            self.summary = None
            logging.getLogger(__name__).exception("GLM energy sample skipped")
        for listener in tuple(self.listeners):
            try:
                listener()
            except Exception:
                logging.getLogger(__name__).exception("GLM energy listener failed")

    async def close(self):
        import logging

        if self.dirty:
            try:
                await self.store.async_save(self.ledger.data)
            except Exception:
                logging.getLogger(__name__).exception("GLM energy storage unavailable")
