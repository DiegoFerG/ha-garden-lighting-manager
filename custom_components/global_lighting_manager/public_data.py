"""Read-only projections. Never recompute arbitration here."""

from .engine import collection_members, with_appearance


def catalog(cfg):
    for pid, p in cfg["profiles"].items():
        origins = {r["id"]: r for r in p["rules"]}
        for program in [p, *p.get("variants", [])]:
            for rule in program["rules"]:
                r = (
                    with_appearance(rule, origins)
                    if program.get("inherit_icons")
                    else rule
                )
                yield dict(
                    profile_id=pid,
                    profile=p["name"],
                    program=None if program is p else program["name"],
                    enabled=program.get("enabled", True) and r.get("enabled", True),
                    id=r["id"],
                    name=r["name"],
                    icon=r.get("icon"),
                    color=r.get("icon_color"),
                    level=r["level"],
                    overrides=r["overrides"],
                    transition=r.get("transition"),
                    transitions=r.get("transitions", {}),
                )


def earliest(values):
    return min((v for v in values if v), default=None)


def snapshot(m):
    cfg = m.cfg
    scenes, lights = {}, {}
    for key, row in m.status.items():
        light = cfg["lights"].get(key)
        if not light:
            continue
        pid = light["profile"]
        upcoming = (row.get("upcoming") or [None])[0]
        if row.get("scene_id"):
            uid = pid, row["program"], row["scene_id"], row["scene_start"]
            scene = scenes.setdefault(
                uid,
                dict(
                    profile_id=pid,
                    profile=cfg["profiles"][pid]["name"],
                    program=row["program"],
                    id=row["scene_id"],
                    name=row["scene"],
                    icon=row["scene_icon"],
                    color=row["scene_icon_color"],
                    start=row["scene_start"],
                    next=upcoming,
                    count=0,
                ),
            )
            scene["count"] += 1
        src = row["source"]
        action = (
            cfg["effects"].get(src)
            if any(c["reason"] == "winner" for c in row.get("candidates", []))
            else None
        )
        manual = row.get("intervention", {})
        gate = row["gate"]
        end = row.get("end") or (row.get("manual_end") if src == "manual" else None)
        lights[key] = dict(
            profile_id=pid,
            profile=cfg["profiles"].get(pid, {}).get("name"),
            scheduled_enabled=light["enabled"],
            next_scene_at=upcoming,
            next_target=row.get("next_level"),
            reasons=list(row["checks"]["reasons"]),
            program=row["program"],
            scene_id=row.get("scene_id"),
            scene=row["scene"],
            scheduled=row["scheduled"],
            actual=row["actual"],
            target=row["level"],
            source=src,
            name=action["name"] if action else manual.get("origin", src),
            effective="external"
            if gate == "blocked"
            else "blocked"
            if gate != "ready"
            else "action"
            if action
            else "forced"
            if manual.get("forced")
            else src,
            authority=row["authority"],
            gate=gate,
            delivery=row.get("phase"),
            allowed=light["live"],
            forced=bool(manual.get("forced")),
            policy=manual.get("policy"),
            end=end,
            next=earliest([upcoming, end]),
            actions=[
                c["id"]
                for c in row.get("candidates", [])
                if c["reason"] in ("winner", "priority")
            ],
            pending_actions=[c["id"] for c in row.get("candidates", [])
                             if c["reason"] in ("waiting_night", "condition_unknown")],
            incident=bool(
                row["checks"]["reasons"]
                or gate not in ("ready", "observe")
                or key in m.faults
            ),
        )

    def summary(axis, ident, group):
        members = collection_members(cfg, axis, ident)
        rows = [lights[k] for k in members if k in lights]

        def readings(field):
            return [r[field] for r in rows if r[field] is not None]

        def mean(field):
            vals = readings(field)
            return round(sum(vals) / len(vals), 2) if vals else None

        return dict(
            name=group["name"],
            **({"parent": group.get("parent", "")} if axis == "zones"
               else {"zone_ids": group.get("zones", [])}),
            total=len(members),
            known=len(readings("actual")),
            on=sum(v > 0 for v in readings("actual")),
            actual=mean("actual"),
            target=mean("target"),
            target_known=len(readings("target")),
            actions=sorted({a for r in rows for a in r["actions"]}),
            next=earliest(r["next"] for r in rows),
            incidents=sum(r["incident"] for r in rows) + len(members) - len(rows),
        )

    return dict(
        schema_version=1,
        entry_id=m.entry.entry_id,
        scenes=list(scenes.values()),
        current=next(iter(scenes.values())) if len(scenes) == 1 else None,
        multiple=len(scenes) > 1,
        lights=lights,
        next=earliest(r["next"] for r in lights.values()),
        **{
            axis: {k: summary(axis, k, v) for k, v in cfg.get(axis, {}).items()}
            for axis in ("zones", "groups")
        },
    )
