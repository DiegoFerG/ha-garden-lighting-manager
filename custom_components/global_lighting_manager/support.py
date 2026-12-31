"""Local support reports. Only export explicitly selected fields."""

from datetime import timedelta

from .forecast import explain


def report(m, start, end, version, ha_version):
    aliases = {}

    def alias(kind, key):
        if not key:
            return None
        table = aliases.setdefault(kind, {})
        return table.setdefault(key, f"{kind}{len(table) + 1}")

    def decision(row):
        out = {
            k: row[k]
            for k in (
                "at",
                "actual",
                "level",
                "scheduled",
                "transition",
                "gate",
                "phase",
            )
            if k in row
        }
        src = row.get("source")
        out["source"] = (
            src if src in ("profile", "manual", "hold") else alias("action", src)
        )
        delivery = row.get("delivery") or {}
        out["delivery"] = {
            k: delivery[k]
            for k in (
                "attempts",
                "sent",
                "target",
                "fade_end",
                "confirmed",
                "next",
                "phase",
            )
            if k in delivery
        }
        out["delivery"]["error"] = bool(delivery.get("error"))
        return out

    def clean(rule):
        if "calendar" in rule:
            rule["calendar"] = alias("calendar", rule["calendar"])
        for child in rule.get("items", []):
            clean(child)

    cfg = m.cfg
    out = dict(
        glm=version,
        ha=ha_version,
        start=start.isoformat(),
        end_exclusive=end.isoformat(),
        zone=str(start.tzinfo),
        mode=m.mode,
        healthy=m.healthy,
        ready=m.ready,
        duration_ms=m.duration,
        errors=m.errors,
        calendar_errors=[alias("calendar", k) for k in m.agenda.failed],
        lights={},
        profiles={},
        recent=[],
        history={},
        recorder="unavailable",
        missing=[],
        truncated=[],
        gaps={},
    )
    for k, l in cfg["lights"].items():
        row = m.status.get(k, {})
        out["lights"][alias("light", k)] = dict(
            profile=alias("profile", l["profile"]),
            guard=alias("controller", l["guard"]),
            authority_ok=not l["guard"] or row.get("authority") == l["required"],
            **{
                x: l[x]
                for x in (
                    "minimum",
                    "maximum",
                    "transition",
                    "enabled",
                    "live",
                    "manual",
                )
            },
            **{"decision": decision(row)},
        )
    for pid, p in cfg["profiles"].items():
        plans = []
        for plan in [p, *p.get("variants", [])]:
            scenes = []
            for r in plan["rules"]:
                scenes.append(
                    dict(
                        trigger=r["trigger"],
                        value=r["value"],
                        day=r.get("day", "auto"),
                        enabled=r.get("enabled", True),
                        level=r["level"],
                        transition=r.get("transition"),
                        overrides={
                            alias("light", k): v for k, v in r["overrides"].items()
                        },
                    )
                )
            plans.append(dict(name=alias("plan", (pid, plan["name"])), scenes=scenes))
        day = m.last_cycle.date() if m.last_cycle else start.date()
        why = explain(p, day, m.agenda.days)
        why["winner"] = alias("plan", (pid, why["winner"] or p["name"]))
        for c in why["candidates"]:
            c["name"] = alias("plan", (pid, c["name"]))
            clean(c["rule"])
        out["profiles"][alias("profile", pid)] = dict(
            plans=plans, day=day.isoformat(), evaluation=why
        )
    for row in m.log:
        if start.timestamp() <= row.get("at", 0) < end.timestamp():
            out["recent"].append(
                dict(light=alias("light", row.get("light")), **decision(row))
            )
    return out


async def export(m, start, end, sensor):
    from homeassistant.const import __version__
    from homeassistant.loader import async_get_integration

    from .runtime import DOMAIN

    if not start < end or end - start > timedelta(days=31):
        raise ValueError("1–31 días")
    version = str((await async_get_integration(m.hass, DOMAIN)).version)
    out = report(m, start, end, version, __version__)
    keys = {k: f"light{i}" for i, k in enumerate(m.cfg["lights"], 1)}
    if sensor:
        keys[sensor] = "glm"
    try:
        from homeassistant.components.recorder import get_instance, history

        recorder = get_instance(m.hass)

        def read():
            for i in range((end - start).days):
                a = start + timedelta(days=i)
                rows = history.get_significant_states(
                    m.hass,
                    a,
                    a + timedelta(days=1),
                    list(keys),
                    significant_changes_only=False,
                )
                for k, name in keys.items():
                    dest = out["history"].setdefault(name, [])
                    if not rows.get(k):
                        out["gaps"].setdefault(name, []).append(a.date().isoformat())
                    for state in rows.get(k, []):
                        if len(dest) >= (2000 if k == sensor else 5000):
                            if name not in out["truncated"]:
                                out["truncated"].append(name)
                            break
                        sample = dict(
                            at=max(a.timestamp(), state.last_updated.timestamp())
                        )
                        if k == sensor:
                            sample["levels"] = {
                                keys[x]: [v.get("actual"), v.get("level")]
                                for x, v in state.attributes.get(
                                    "decisions", {}
                                ).items()
                                if x in keys and isinstance(v, dict)
                            }
                        else:
                            sample["state"] = (
                                state.state
                                if state.state in ("on", "off", "unavailable")
                                else "unknown"
                            )
                            b = state.attributes.get("brightness")
                            sample["brightness"] = (
                                b if isinstance(b, (int, float)) else None
                            )
                        dest.append(sample)

        await recorder.async_add_executor_job(read)
        out["recorder"] = "available"
    except Exception:
        out["recorder"] = "partial" if out["history"] else "unavailable"
    out["missing"] = [n for n in keys.values() if not out["history"].get(n)]
    return out
