"""Pure lighting decisions. All deadlines use Unix seconds."""

import re
from datetime import datetime, time, timedelta
from math import isfinite

from . import inputs
from .availability import authorized, missing
from .exceptions import combine, program_for, validate_exception


def initial(lights):
    def rule(key, name, trigger, value, level):
        return dict(
            id=key, name=name, trigger=trigger, value=value, level=level, overrides={}
        )

    return {
        "profiles": {
            "access": {
                "name": "Access",
                "rules": [
                    rule("day", "Day", "sunrise", 0, 0),
                    rule("dusk", "Twilight", "sunset", 0, 5),
                    rule("dark", "Evening", "descending", -6, 50),
                    rule("night", "Night", "time", "23:15", 15),
                    rule("cut", "After midnight", "time", "00:15", 0),
                ],
            }
        },
        "lights": {
            key: dict(
                profile="access",
                live=False,
                enabled=True,
                transition=3,
                manual=100,
                minimum=1,
                maximum=100,
                guard="",
                required="on",
                contact="",
            )
            for key in lights
        },
        "effects": {
            "arrival": dict(
                name="Arrival",
                kind="temporary",
                duration=15,
                priority=60,
                level=75,
                all=True,
                targets={},
                blocked=[],
                transition=3,
                enabled=True,
            )
        },
    }


def check(ok, field):
    if not ok:
        raise ValueError(field)


def number(n, low, high):
    return type(n) in (float, int) and isfinite(n) and low <= n <= high


def validate_appearance(item):
    for key, pattern in (
        ("icon", r"mdi:[a-z0-9-]{1,100}"),
        ("icon_color", r"#[0-9a-fA-F]{6}"),
    ):
        value = item.get(key, "")
        check(
            isinstance(value, str) and (not value or re.fullmatch(pattern, value)), key
        )


def collection_members(cfg, axis, ident):
    """Resolve direct lights and zone descendants, including zones linked to groups."""
    items = cfg.get(axis, {})
    if ident not in items:
        return set()
    members = set()
    if axis == "groups":
        members.update(items[ident]["members"])
        for zone in items[ident].get("zones", []):
            members.update(collection_members(cfg, "zones", zone))
        return members
    pending, visited = [ident], set()
    while pending:
        current = pending.pop()
        if current in visited:
            continue
        visited.add(current)
        members.update(items[current]["members"])
        if axis == "zones":
            pending.extend(k for k, item in items.items() if item.get("parent") == current)
    return members


def validate_zone_tree(cfg):
    zones = cfg.get("zones", {})
    for ident, item in zones.items():
        parent = item.get("parent", "")
        check(isinstance(parent, str) and (not parent or parent in zones), "Unknown parent zone")
        seen = {ident}
        while parent:
            check(parent not in seen, "Zone hierarchy cycle")
            seen.add(parent)
            parent = zones[parent].get("parent", "")
            check(isinstance(parent, str) and (not parent or parent in zones), "Unknown parent zone")


def validate(cfg):
    """Reject malformed imports before any change to the running configuration."""
    check(
        isinstance(cfg, dict)
        and set(cfg) - {"energy", "zones", "groups", "journal", "delivery", "external_states", "inputs", "discovery"}
        == {"lights", "profiles", "effects"},
        "collections",
    )
    check(type(cfg.get("energy",False)) is bool, "energy")
    discovery = cfg.get("discovery", {})
    check(isinstance(discovery, dict) and set(discovery) <= {"ignored"}, "discovery")
    ignored = discovery.get("ignored", [])
    check(isinstance(ignored, list) and all(isinstance(k, str) and re.fullmatch(r"(?:light|switch)\.[a-z0-9_]+", k) for k in ignored)
          and len(set(ignored)) == len(ignored), "discovery ignored")
    journal = cfg.get("journal", {})
    check(isinstance(journal, dict) and set(journal) <= {"days", "limit", "copies"}, "journal")
    for field, default, high in (("days", 14, 90), ("limit", 500, 3000), ("copies", 5, 15)):
        v = journal.get(field, default)
        check(type(v) is int and 1 <= v <= high, "journal")
    policy = cfg.get("delivery", {})
    check(
        isinstance(policy, dict) and set(policy) <= {"retries", "delay", "alerts", "grace"},
        "delivery",
    )
    for field, default, low, high in [("retries", 3, 0, 5), ("delay", 5, 2, 60), ("grace", 0, 0, 300)]:
        n = policy.get(field, default)
        check(type(n) is int and low <= n <= high, field)
    check(type(policy.get("alerts", True)) is bool, "alerts")
    aliases = cfg.get("external_states", [])
    check(isinstance(aliases, list), "external_states")
    seen = set()
    for item in aliases:
        check(
            isinstance(item, dict)
            and set(item) == {"entity", "required", "value", "alias"}
            and all(isinstance(s, str) and s.strip() for s in item.values()),
            "external_states",
        )
        key = (item["entity"], item["required"], item["value"])
        check(
            re.fullmatch(r"(binary_sensor|sensor|input_boolean)\.[a-z0-9_]+", key[0])
            and key[1] != key[2]
            and not missing(key[2])
            and len(item["alias"]) <= 80
            and key not in seen,
            "external_states",
        )
        seen.add(key)
    for group, items in cfg.items():
        if group in ("energy", "journal", "delivery", "external_states", "inputs", "discovery"):
            continue
        check(isinstance(items, dict), group)
        check(
            not set(items).intersection({"__proto__", "constructor", "prototype"}),
            "reserved id",
        )
        for key, obj in items.items():
            check(
                isinstance(obj, dict) and re.fullmatch(r"[a-z0-9_]+", key)
                if group != "lights"
                else re.fullmatch(r"(?:light|switch)\.[a-z0-9_]+", key),
                key,
            )
            if group != "lights":
                check(isinstance(obj["name"], str) and obj["name"].strip(), key)
            for flag in ("enabled", "live", "all"):
                check(type(obj.get(flag, False)) is bool, flag)
    for axis in ("zones", "groups"):
        names = set()
        for collection in cfg.get(axis, {}).values():
            name = collection["name"].strip().casefold()
            check(name not in names, "Duplicate " + axis)
            names.add(name)
            members = collection.get("members")
            check(
                isinstance(members, list)
                and all(isinstance(k, str) and k in cfg["lights"] for k in members)
                and len(members) == len(set(members)),
                "Invalid members",
            )
    validate_zone_tree(cfg)
    for group in cfg.get("groups", {}).values():
        zones = group.get("zones", [])
        check(
            isinstance(zones, list)
            and all(isinstance(z, str) and z in cfg.get("zones", {}) for z in zones)
            and len(zones) == len(set(zones)),
            "Invalid group zones",
        )
    contacts = set()
    bridges = set()
    for key, l in cfg["lights"].items():
        meter = l.get("meter", {})
        check(isinstance(meter, dict) and set(meter) <= {"power","energy","alerts","mute","tolerance","seconds","floor"}, "meter")
        for field in ("power","energy"):
            ident = meter.get(field, "")
            check(isinstance(ident,str) and (ident in ("","none") or re.fullmatch(r"sensor\.[a-z0-9_]+",ident)), "meter")
        check(all(type(meter.get(f,False)) is bool for f in ("alerts","mute")), "meter")
        check(number(meter.get("floor",.1),0,100000) and number(meter.get("tolerance",35),1,500)
              and number(meter.get("seconds",120),30,86400), "meter")
        check(type(l.get("exclude_global", False)) is bool, "exclude_global")
        check(l.get("purpose", "") in ("", "path", "ambient", "decorative", "task", "safety"), "purpose")
        check(l["profile"] == "" or l["profile"] in cfg["profiles"], "profile")
        check(
            number(l["minimum"], 1, 100) and number(l["maximum"], l["minimum"], 100),
            "limits",
        )
        check(number(l["transition"], 0, 300) and number(l["manual"], 1, 100), "light")
        check(isinstance(l["guard"], str) and isinstance(l["contact"], str), "entity")
        check(type(l["live"]) is bool and type(l["enabled"]) is bool, "flags")
        check(
            not l["guard"]
            or re.fullmatch(
                r"(binary_sensor|sensor|input_boolean)\.[a-z0-9_]+", l["guard"]
            ),
            "guard",
        )
        check(
            isinstance(l["required"], str)
            and l["required"] not in ("", "unknown", "unavailable"),
            "required",
        )
        if l.get("bridge"):
            check(l["bridge"] not in bridges, "duplicate local adapter")
            bridges.add(l["bridge"])
            check(
                l["contact"] and re.fullmatch(r"glm_[a-z0-9_]+", l["bridge"]), "bridge"
            )
        if l["contact"]:
            check(
                re.fullmatch(r"sensor\.[a-z0-9_]+", l["contact"])
                and l["contact"] not in contacts,
                "contact",
            )
            contacts.add(l["contact"])

    def levels(values, exclude=False, maximum=100):
        check(isinstance(values, dict), "levels")
        for key, n in values.items():
            check(
                key in cfg["lights"]
                and number(n, -1 if exclude else 0, maximum)
                and (n >= 0 or n == -1),
                "target " + key,
            )

    for p in cfg["profiles"].values():
        variants = p.get("variants", [])
        check(isinstance(variants, list), "variants")
        occupied = set()
        for variant in variants:
            check(isinstance(variant, dict), "variant")
            check(
                isinstance(variant.get("name"), str) and variant["name"].strip(),
                "variant name",
            )
            check(type(variant.get("enabled")) is bool, "variant enabled")
            if variant.get("mode", "weekly") != "weekly":
                validate_exception(variant)
                continue
            days = variant.get("days")
            check(
                isinstance(days, list)
                and all(type(d) is int and 0 <= d <= 6 for d in days)
                and len(days) == len(set(days)),
                "weekdays",
            )
            if variant["enabled"]:
                check(
                    days and occupied.isdisjoint(days),
                    "Missing or overlapping weekdays",
                )
                occupied.update(days)
        for program in [p, *variants]:
            check(isinstance(program.get("rules"), list), "rules")
            validate_rules(program, levels)
            if program is not p and program["enabled"]:
                check(
                    any(r.get("enabled", True) for r in program["rules"]),
                    "Empty weekly schedule",
                )
    for key, e in cfg["effects"].items():
        validate_appearance(e)
        order = e.get("display_order", 0)
        check(type(order) is int and 0 <= order <= 9999, "display_order")
        check(type(e.get("quick_visible", True)) is bool, "quick_visible")
        e["kind"] = {"arrival": "temporary", "special": "ambient"}.get(
            e["kind"], e["kind"]
        )
        check(e["kind"] in ("temporary", "ambient", "event"), "kind")
        check(
            e["kind"] != "temporary" or e["duration"] > 0,
            "Temporary actions require a duration",
        )
        check(e["kind"] != "event" or e.get("trigger"), "Event requires an entity")
        for flag in ("restart", "override", "interruptible"):
            check(type(e.get(flag, False)) is bool, flag)
        for delay in ("delay_on", "delay_off"):
            check(number(e.get(delay, 0), 0, 86400), delay)
        if "conditions" in e:
            validate_filter(e["conditions"])
        check(
            number(e["level"], 0, 100)
            and number(e["duration"], 0, 525600)
            and number(e["transition"], 0, 300),
            "duration/level",
        )
        check(
            number(e["priority"], 1, 79)
            and type(e["enabled"]) is bool
            and type(e["all"]) is bool,
            "priority",
        )
        check(
            isinstance(e["blocked"], list)
            and all(k in cfg["effects"] and k != key for k in e["blocked"]),
            "blocked",
        )
        if e.get("trigger"):
            check(
                re.fullmatch(
                    r"(binary_sensor|sensor|input_boolean|person|device_tracker|calendar|cover|sun)\.[a-z0-9_]+",
                    e["trigger"],
                ),
                "trigger",
            )
            check(
                isinstance(e["match"], str)
                and e["match"] not in ("", "unavailable", "unknown")
                and type(e["release"]) is bool,
                "match",
            )
        for target, excluded in e.get("exceptions", {}).items():
            check(
                target in cfg["effects"]
                and isinstance(excluded, list)
                and all(k in cfg["lights"] for k in excluded),
                "exception",
            )
        if "scope" in e:
            scope = e["scope"]
            check(
                isinstance(scope, dict)
                and set(scope) == {"zones", "groups"}
                and not e["all"],
                "scope",
            )
            for axis, ids in scope.items():
                check(
                    isinstance(ids, list)
                    and all(isinstance(i, str) and i in cfg.get(axis, {}) for i in ids)
                    and len(ids) == len(set(ids)),
                    "Unknown zone or group",
                )
            check(any(scope.values()), "Empty scope")
        if "application" in e:
            application = e["application"]
            check(isinstance(application, dict) and set(application) == {"kind", "elevation", "all", "lights", "groups", "zones"}, "application")
            check(application["kind"] == "night" and number(application["elevation"], -18, 0)
                  and type(application["all"]) is bool, "application night")
            for axis in ("lights", "groups", "zones"):
                ids = application[axis]
                check(isinstance(ids, list) and all(isinstance(i, str) and i in cfg.get(axis, {}) for i in ids)
                      and len(ids) == len(set(ids)), "application " + axis)
        levels(e["targets"], True)
    inputs.validate(cfg)
    return cfg


def validate_rules(p, levels):
    seen = set()
    previous = None
    seen_clocks = set()
    offset = 0
    check(type(p.get("inherit_icons", False)) is bool, "inherit_icons")
    for r in p["rules"]:
        source = r.get("appearance_from", r["id"])
        check(isinstance(source, str) and re.fullmatch("[a-z0-9_]*", source), "appearance_from")
        validate_appearance(r)
        check(
            isinstance(r["name"], str)
            and r["name"].strip()
            and r["id"] not in seen
            and re.fullmatch("[a-z0-9_]+", r["id"]),
            "rule",
        )
        seen.add(r["id"])
        t, v = r["trigger"], r["value"]
        check(
            type(r.get("enabled", True)) is bool and number(r["level"], 0, 100),
            "scene",
        )
        if t == "time":
            if isinstance(v, str) and re.fullmatch(r"[0-9]:[0-5][0-9]", v):
                v = r["value"] = "0" + v
            check(isinstance(v, str) and re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", v), "time")
            mode = r.get("day", "auto")
            check(mode in ("auto", "same", "next"), "day")
            if r.get("enabled", True):
                if mode == "auto":
                    check(v not in seen_clocks, "clock order")
                    if previous and v < previous[1]:
                        offset += 1
                else:
                    offset = int(mode == "next")
                check(
                    offset <= 1 and (previous is None or (offset, v) > previous),
                    "clock order",
                )
                seen_clocks.add(v)
                previous = (offset, v)
        elif t in ("sunrise", "sunset"):
            check(number(v, -720, 720), "offset")
        else:
            check(t in ("ascending", "descending") and number(v, -90, 90), "elevation")
        levels(r["overrides"])
        if "transition" in r:
            check(number(r["transition"], 0, 300), "Scene transition 0–300")
        fades = r.get("transitions", {})
        levels(fades, maximum=300)


def with_appearance(rule, origins):
    """Empty link opts out. Missing origins fall back to the local style."""
    origin = origins.get(rule.get("appearance_from", rule["id"]))
    if origin is None:
        return rule
    return dict(rule, icon=origin.get("icon"), icon_color=origin.get("icon_color"))


def timeline(profile, now, solar, agenda=None):
    """Resolve ordered scenes within a cycle starting at the first rule.

    Each fixed time acts as a boundary for preceding solar events. A missing
    solar event skips that rule. A clock wrap places the cut on the next day.
    """
    events = []
    variants = profile.get("variants", [])
    for offset in range(-8, 9) if variants else range(-2, 3):
        day = now.date() + timedelta(days=offset)
        origin = day
        program = program_for(profile, day, agenda or {})
        rules = [r for r in program["rules"] if r.get("enabled", True)]
        if program is not profile and program.get("inherit_icons"):
            origins = {item["id"]: item for item in profile["rules"]}
            rules = [with_appearance(r, origins) for r in rules]
        previous_clock = None
        last = None
        cycle = []
        for r in rules:
            kind, val = r["trigger"], r["value"]
            if kind == "time":
                mode = r.get("day", "auto")
                if mode != "auto":
                    day = origin + timedelta(days=int(mode == "next"))
                elif (
                    previous_clock is not None
                    and val < previous_clock
                    and day == origin
                ):
                    day += timedelta(days=1)
                previous_clock = val
                at = datetime.combine(
                    day, time.fromisoformat(val), now.tzinfo
                ).timestamp()
                if (
                    mode == "auto"
                    and day == origin
                    and len(cycle) > 0
                    and last
                    and at < last
                    and int(val[:2]) < 12
                    and cycle[-1][1]["trigger"] in ("sunset", "descending")
                ):
                    day += timedelta(days=1)
                    at = datetime.combine(
                        day, time.fromisoformat(val), now.tzinfo
                    ).timestamp()
                while (
                    cycle and cycle[-1][0] >= at and cycle[-1][1]["trigger"] != "time"
                ):
                    cycle.pop()
            else:
                at = solar(day, kind, val)
                if at is None:
                    continue
                if last is not None and at < last:
                    if (
                        kind in ("ascending", "descending")
                        and cycle
                        and cycle[-1][1]["trigger"] in ("sunrise", "sunset")
                    ):
                        at = last
                    else:
                        continue
            cycle.append(
                (
                    at,
                    dict(
                        r, origin=origin.isoformat(), program=program["name"] if program is not profile else None
                    ),
                )
            )
            last = at
        events.extend(cycle)
    return sorted(events, key=lambda x: x[0])


def session(state, effects, key, on, now):
    active = state.setdefault("sessions", {})
    if not on:
        active.pop(key, None)
        return
    e = effects[key]
    check(e["enabled"], "disabled")
    if key in active and (not active[key]["end"] or active[key]["end"] > now):
        if e["kind"] == "temporary" and e.get("restart"):
            active[key].update(start=now, end=now + e["duration"] * 60)

        return
    duration = e["duration"] * 60
    active[key] = {"start": now, "end": now + duration if duration else 0, "skip": []}


def manual(state, key, level, end):
    bases = state.setdefault("manual", {})
    if level is None:
        bases.pop(key, None)
    else:
        check(number(level, 0, 100), "level")
        bases[key] = {"level": level, "end": end}
    for s in state.get("sessions", {}).values():
        if key not in s["skip"]:
            s["skip"].append(key)


def expire(state, cfg, now):
    for group, allowed in (("manual", cfg["lights"]), ("sessions", cfg["effects"])):
        records = state.setdefault(group, {})
        for key, record in list(records.items()):
            if (
                key not in allowed
                or (record["end"] and now >= record["end"])
                or (group == "sessions" and not allowed[key]["enabled"])
            ):
                del records[key]


def action_level(cfg, effect, key):
    """Match any selected member set per axis, requiring both axes when specified."""
    scope = effect.get("scope")
    if scope is not None:
        if not any(scope.values()) or not all(
            not ids or any(key in collection_members(cfg, axis, i) for i in ids)
            for axis, ids in scope.items()
        ):
            return -1
    if effect["all"] and cfg["lights"][key].get("exclude_global"):
        return -1
    default = effect["level"] if scope or effect["all"] else -1
    return effect["targets"].get(key, default)


def application_required(cfg, effect, key):
    """The condition applies only to selected destinations, never grants participation."""
    rule = effect.get("application")
    return bool(rule and (rule["all"] or key in rule["lights"] or any(
        key in collection_members(cfg, axis, ident)
        for axis in ("groups", "zones") for ident in rule[axis]
    )))


def resolve(cfg, state, key, events, now, held=None, application=None):
    light = cfg["lights"][key]
    past = [r for at, r in events if at <= now]
    at, following = next(((at, r) for at, r in events if at > now), (None, None))
    rule = past[-1] if past else None
    level = rule["overrides"].get(key, rule["level"]) if rule else None
    result = dict(
        scene_id=rule.get("id") if rule else None,
        scene_start=next((stamp for stamp, item in reversed(events) if item is rule and stamp <= now), None),
        candidates=[],
        program=rule.get("program") if rule else None,
        scene=rule["name"] if rule else None,
        scheduled=level,
        scene_icon=(rule or {}).get("icon"),
        scene_icon_color=(rule or {}).get("icon_color"),
        upcoming=(at, following["name"]) if following else None,
        next_icon=(following or {}).get("icon"),
        next_icon_color=(following or {}).get("icon_color"),
        next_level=following["overrides"].get(key, following["level"])
        if following
        else None,
        transition=light["transition"],
    )
    source = "profile"
    override = state.get("manual", {}).get(key) or held
    if not light["enabled"] or not light["profile"]:
        source = "hold"
        level = state.get("hold", {}).get(key)
    if override:
        result["manual_end"] = override.get("end") or None
        if override.get("origin"):
            result["intervention"] = dict(override)
        level = override["level"]
        source = "manual"
    candidates = []
    waiting = {}
    for eid, s in state.get("sessions", {}).items():
        effect = cfg["effects"][eid]
        target = action_level(cfg, effect, key)
        if target >= 0:
            result["candidates"].append(dict(id=eid, priority=effect["priority"], end=s["end"], level=target))
        if (
            target < 0
            or (override and override.get("forced"))
            or (
                key in s["skip"]
                and (
                    effect["kind"] == "temporary"
                    or (effect["kind"] == "event" and effect.get("interruptible", True))
                )
            )
            or (
                override
                and effect["kind"] != "temporary"
                and not (effect["kind"] == "event" and effect.get("override"))
            )
        ):
            continue
        if target >= 0 and application_required(cfg, effect, key):
            condition = (application or {}).get(eid)
            if condition is not True:
                waiting[eid] = "waiting_night" if condition is False else "condition_unknown"
                continue
        candidates.append((effect["priority"], s["start"], eid, target))
    inhibited = {}
    participants = {item[2] for item in candidates}
    blocked = set()
    for _, _, eid, _ in sorted(candidates, reverse=True):
        if eid not in blocked:
            blocked.update(cfg["effects"][eid]["blocked"])
            blocked.update(
                other
                for other, lights in cfg["effects"][eid].get("exceptions", {}).items()
                if key in lights
            )
            for other in (blocked & participants) - inhibited.keys():
                inhibited[other] = eid
    if inhibited:
        result["inhibited"] = inhibited
    winner = max((c for c in candidates if c[2] not in blocked), default=None)
    for item in result["candidates"]:
        eid = item["id"]
        item["blocked_by"] = inhibited.get(eid)
        item["reason"] = (
            waiting[eid] if eid in waiting else
            "winner" if winner and winner[2] == eid else
            "blocked" if eid in inhibited else
            "priority" if eid in participants else
            "forced" if override and override.get("forced") else
            "skipped" if key in state["sessions"][eid]["skip"] else "manual"
        )
    result["arrival_end"] = 0
    if winner:
        _, _, source, level = winner
        if cfg["effects"][source]["kind"] == "temporary":
            result["arrival_end"] = state["sessions"][source]["end"]
        result.update(
            transition=cfg["effects"][source]["transition"],
            end=state["sessions"][source]["end"],
        )
    elif source == "profile" and rule:
        result["transition"] = rule.get("transitions", {}).get(
            key, rule.get("transition", light["transition"])
        )
    if level:
        level = max(light["minimum"], min(level, light["maximum"]))
    return dict(result, source=source, level=level)


def gate(light, actual, authority):
    if not light["live"]:
        return "observe"
    if not authorized(light, authority):
        return "blocked"
    return "unavailable" if actual is None else "ready"


def reconcile(state, key, light, record, now, events, location):
    """Use confirmed local action, never invert the reported output a second time."""
    from .schedule import expiry

    seq, stamp, level = map(int, record.split(":"))
    check(
        seq >= 0 and 0 <= level <= 100 and 0 <= stamp <= now.timestamp() + 5,
        "local clock",
    )
    history = state.setdefault("history", {})
    previous = history.get(key, [-1, 0])
    check(seq >= previous[0] and stamp >= previous[1], "counter reset")
    if seq == previous[0]:
        check(stamp == previous[1], "sequence")
        return
    check(not seq or stamp > 0, "clock")
    history[key] = [seq, stamp]
    if not seq or stamp < state.get("ordered", {}).get(key, 0):
        return
    end = expiry(level, datetime.fromtimestamp(stamp, now.tzinfo), events, location)
    if not light["enabled"] or not light["profile"]:
        state["manual"].pop(key, None)
        state["hold"][key] = level
    elif end > now.timestamp():
        state["manual"][key] = {"level": level, "end": end}
    else:
        state["manual"].pop(key, None)
    for s in state["sessions"].values():
        if int(s["start"]) <= stamp and key not in s["skip"]:
            s["skip"].append(key)


def validate_filter(node):
    check(isinstance(node, dict), "condition")
    op = node.get("op")
    if op in ("and", "or", "not"):
        check(
            isinstance(node.get("items"), list) and (op == "and" or node["items"]),
            "group",
        )
        for child in node["items"]:
            validate_filter(child)
        return
    if op == "clock":
        for key in ("from", "to"):
            v = node[key]
            if isinstance(v, str) and re.fullmatch(r"[0-9]:[0-5][0-9]", v):
                v = node[key] = "0" + v
            check(isinstance(v, str) and re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", node[key]), "HH:MM")
        return
    if op == "last_on":
        check(
            re.fullmatch(r"[a-z_]+\.[a-z0-9_]+", node["entity"])
            and number(node["seconds"], 0, 31536000),
            "last on",
        )
        return
    check(op in ("eq", "ne", "lt", "le", "gt", "ge"), "operator")
    check(
        isinstance(node.get("entity"), str)
        and re.fullmatch(r"[a-z_]+\.[a-z0-9_]+", node["entity"]),
        "condition entity",
    )
    check(
        isinstance(node.get("value"), str) and node["value"].strip(), "condition value"
    )
    check(number(node.get("seconds", 0), 0, 31536000), "seconds")
    check(isinstance(node.get("attribute", ""), str), "attribute")
    if op not in ("eq", "ne"):
        check(isfinite(float(node["value"])), "numeric value")


def matches(node, lookup, now, due, context=None):
    trace = (context or {}).get("trace")
    if trace is None:
        return _matches(node, lookup, now, due, context)
    index = len(trace)
    trace.append(None)
    result = _matches(node, lookup, now, due, context)
    trace[index] = result
    return result


def _matches(node, lookup, now, due, context):
    """Unknown inputs cannot turn into a match through negation."""
    op = node["op"]
    if op in ("and", "or", "not"):
        values = [matches(x, lookup, now, due, context) for x in node["items"]]
        return combine(op, values)
    if op == "clock":
        local = context["local"]
        due.append(now + 60 - local.second - local.microsecond / 1000000)
        a, b, v = node["from"], node["to"], local.strftime("%H:%M")
        return a <= v < b if a <= b else v >= a or v < b
    obj = lookup(node["entity"])
    if not obj or obj.state in ("unknown", "unavailable"):
        return None
    if op == "last_on":
        stamp = context["last"].get(node["entity"])
        if stamp is None:
            return None
        deadline = stamp + node["seconds"]
        if deadline > now:
            due.append(deadline)
        return now >= deadline
    attr = node.get("attribute")
    a = obj.attributes.get(attr) if attr else obj.state
    if a is None:
        return None
    b = node["value"]
    if op in ("eq", "ne"):
        ok = (str(a) == b) == (op == "eq")
    else:
        try:
            a, b = float(a), float(b)
        except (ValueError, TypeError):
            return None
        if not isfinite(a):
            return None
        ok = {"lt": a < b, "le": a <= b, "gt": a > b, "ge": a >= b}[op]
    if ok and node.get("seconds"):
        at = obj.last_changed.timestamp() + node["seconds"]
        if at > now:
            due.append(at)
            return False
    return ok


def automate(cfg, state, lookup, now, due, edge=None, local=None, reports=None):
    """A rising edge starts a timed action. An event follows a level."""

    def monitored(node):
        if node.get("op") == "last_on":
            yield node["entity"]
        for child in node.get("items", []):
            yield from monitored(child)

    last = state.setdefault("last_on", {})
    sensors = {
        k
        for effect in cfg["effects"].values()
        for k in monitored(effect.get("conditions", {}))
    }
    for key in list(last):
        if key not in sensors:
            del last[key]
    for key in sensors:
        obj = lookup(key)
        if edge and edge[0] == key and edge[2] == "on":
            last[key] = now
        elif obj and obj.state == "on":
            last[key] = max(last.get(key, 0), obj.last_changed.timestamp())
    context = {"local": local, "last": last}
    tracking = state.setdefault("events", {})
    effects = cfg["effects"]
    for key in list(tracking):
        if (
            key not in effects
            or not effects[key]["enabled"]
            or effects[key]["kind"] != "event"
        ):
            del tracking[key]
    for key, e in effects.items():
        trigger = e.get("trigger")
        if not trigger or not e["enabled"]:
            continue
        event = e["kind"] == "event"
        if not event and not (edge and trigger == edge[0]):
            continue
        obj = lookup(trigger)
        current = (obj.state if obj else None) if event else edge[2]
        trace = []

        def record(reason):
            if reports is not None:
                reports[key] = dict(at=now, reason=reason, trace=trace)

        valid = current == e["match"] and matches(
            e.get("conditions", {"op": "and", "items": []}),
            lookup,
            now,
            due if event else [],
            dict(context, trace=trace),
        )
        if not event:
            if current == e["match"]:
                if valid:
                    active = state["sessions"].get(key)
                    session(state, effects, key, True, now)
                    record(
                        "started"
                        if not active
                        else "restart"
                        if e["kind"] == "temporary" and e.get("restart")
                        else "already"
                    )
                else:
                    record("conditions")
            elif edge[1] == e["match"] and e.get("release"):
                session(state, effects, key, False, now)
                record("exit")
            continue
        on = bool(valid)
        rec = tracking.setdefault(key, {})
        if current == e["match"] and not on:
            prior = (reports or {}).get(key, {})
            if (
                prior.get("reason") != "conditions"
                or prior.get("trace") != trace
                or (edge and trigger == edge[0])
            ):
                record("conditions")
        if rec.get("on") != on:
            rec.clear()
            rec.update(on=on, since=now)
            if on:
                record("delay" if key not in state["sessions"] else "resume")
            elif current != e["match"] and (
                key in state["sessions"]
                or (reports or {}).get(key, {}).get("reason") == "delay"
            ):
                record("exit")
        active = state["sessions"].get(key)
        if active and active.get("test"):
            continue
        if on and not rec.get("cancel"):
            if active:
                active["end"] = 0
            else:
                start = rec["since"] + e.get("delay_on", 0)
                if start <= now:
                    session(state, effects, key, True, now)
                    record("started")
                    state["sessions"][key]["end"] = 0
                else:
                    due.append(start)
        elif active:
            end = rec["since"] + e.get("delay_off", 0)
            if end <= now or rec.get("cancel"):
                session(state, effects, key, False, now)
            else:
                active["end"] = end


def targets(cfg, selection):
    """Resolve dashboard requests inside the serialized cycle."""
    check(
        bool(selection) and set(selection) <= {"light", "zone", "group"},
        "Missing selection",
    )
    lights = cfg["lights"]
    if "light" in selection:
        check(
            len(selection) == 1 and selection["light"] in lights,
            "Choose one GLM light or collections",
        )
        return [selection["light"]]
    result = list(lights)
    for name, ident in selection.items():
        collection = cfg.get(name + "s", {}).get(ident)
        check(collection is not None, "Unknown " + name)
        result = [k for k in result if k in collection_members(cfg, name + "s", ident)]
    check(bool(result), "No matching lights")
    return result
