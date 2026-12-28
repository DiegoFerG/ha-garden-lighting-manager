"""Read-only projections using the production schedule and intensity limits."""

from datetime import date, datetime, time, timedelta

from .engine import resolve
from .exceptions import Agenda, calendars, evaluate, program_for
from .schedule import build


def trace(node, day, agenda):
    result = evaluate(node, day, agenda)
    item = dict(result=result)
    if "items" in node:
        return dict(
            item, op=node["op"], items=[trace(n, day, agenda) for n in node["items"]]
        )
    for key in (
        "mode",
        "days",
        "start",
        "until",
        "annual",
        "calendar",
        "eve",
        "absent",
    ):
        if key in node:
            item[key] = node[key]
    if node["mode"] == "calendar":
        item.update(
            day=(day + timedelta(days=int(node.get("eve", False)))).isoformat(),
            match=node.get("match", "contains")
            if node.get("contains", "").strip()
            else "any",
            found=None if result is None else result != node.get("absent", False),
        )
    return item


def explain(profile, day, agenda):
    winner = program_for(profile, day, agenda)
    candidates = []
    for plan in profile.get("variants", []):
        mode = plan.get("mode", "weekly")
        condition = (
            plan["criteria"]
            if mode == "combined"
            else dict(mode="weekly", days=plan["days"])
            if mode == "weekly"
            else plan
        )
        rule = trace(condition, day, agenda)
        candidates.append(
            dict(
                name=plan["name"],
                enabled=plan["enabled"],
                selected=winner is plan,
                priority=0 if mode == "weekly" else plan["priority"],
                rule=rule,
            )
        )
    return dict(
        winner=winner["name"] if winner is not profile else None,
        candidates=candidates,
        uncertain=any(c["enabled"] and c["rule"]["result"] is None for c in candidates),
    )


def project(cfg, location, agenda, start, end, keys):
    rows, choices = [], {}
    left, right = start.timestamp(), end.timestamp()
    cursor = start
    timelines = {k: {} for k in cfg["profiles"]}
    while cursor.timestamp() < right:
        for pid, events in build(cfg, cursor, location, agenda).items():
            timelines[pid].update(events)
        cursor += timedelta(days=3)
    for pid, profile in cfg["profiles"].items():
        lights = [
            k
            for k in keys
            if cfg["lights"][k]["profile"] == pid and cfg["lights"][k]["enabled"]
        ]
        if not lights:
            continue
        choices[pid] = {}

        def decision(day):
            key = day.isoformat()
            if key not in choices[pid]:
                choices[pid][key] = explain(profile, day, agenda)
            return choices[pid][key]

        for offset in range((end.date() - start.date()).days + 1):
            decision(start.date() + timedelta(days=offset))
        events = sorted(timelines[pid].items())
        for i, (at, r) in enumerate(events):
            until = events[i + 1][0] if i + 1 < len(events) else right
            if at >= right or until <= left:
                continue
            why = decision(date.fromisoformat(r["origin"]))
            targets = {}
            for k in lights:
                value = resolve(cfg, {}, k, [(at, r)], at)["level"]
                targets.setdefault(value, []).append(k)
            for level, members in targets.items():
                rows.append(
                    dict(
                        start=max(at, left),
                        end=min(until, right),
                        at=at,
                        origin=r["origin"],
                        profile=profile["name"],
                        pid=pid,
                        program=r["program"],
                        scene=r["name"],
                        icon=r.get("icon"),
                        color=r.get("icon_color"),
                        level=level,
                        lights=members,
                        uncertain=why["uncertain"],
                    )
                )
    return dict(
        rows=sorted(rows, key=lambda x: x["start"]),
        choices=choices,
        zone=str(start.tzinfo),
    )


async def forecast(manager, start, end, keys=None):
    if not start < end or end - start > timedelta(days=93):
        raise ValueError("Invalid forecast interval")
    cfg = manager.cfg
    ids = calendars(cfg)
    from homeassistant.helpers import entity_registry as er

    registry = er.async_get(manager.hass)
    # Never read another GLM projection back into the calendar engine.
    ids = {
        k
        for k in ids
        if getattr(registry.async_get(k), "platform", None) != "garden_lighting_manager"
    }
    agenda = Agenda()
    await agenda.refresh(
        manager.hass, ids, start, span=21 + (end.date() - start.date()).days
    )
    return await manager.hass.async_add_executor_job(
        project,
        cfg,
        manager.location,
        agenda.days,
        start,
        end,
        tuple(cfg["lights"]) if keys is None else keys,
    )


def midnight(day, zone):
    return datetime.combine(day, time.min, zone)
