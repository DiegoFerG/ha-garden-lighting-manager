"""Optional physical inputs. Resolve inside the manager's serialized cycle."""

import re
from math import isfinite

from . import engine
from .availability import missing

ACTIONS = ("start", "stop", "toggle_action")
HELD = ("while_on", "while_off")
EDGES = ("rise", "fall", "change")
COMMANDS = ("on", "off", "toggle", "toggle_auto", "force", "auto", "scene", "follow")
POLICIES = ("immediate", "next", "timer", "cancel")


def validate(cfg):
    bindings = cfg.get("inputs", [])
    check = engine.check
    check(isinstance(bindings, list) and len(bindings) <= 256, "inputs")
    ids, seen = set(), set()
    for b in bindings:
        check(
            isinstance(b, dict)
            and all(type(b.get(flag, True)) is bool for flag in ("enabled", "source_enabled"))
            and all(
                isinstance(v, str)
                for k, v in b.items()
                if k not in ("sun_angle", "seconds", "lux", "clear_lux", "dwell", "enabled", "source_enabled")
            ),
            "inputs",
        )
        ident = b.get("id", "")
        check(re.fullmatch("[a-z0-9_]{1,64}", ident) and ident not in ids, "input_id")
        ids.add(ident)
        source, kind, cmd = b.get("entity", ""), b.get("kind"), b.get("command")
        check(kind in (*HELD, *EDGES, "event", "service"), "input_source")
        if kind != "service":
            domains = (
                "event|sensor"
                if kind == "event"
                else "binary_sensor|switch|input_boolean|sensor"
            )
            check(re.fullmatch(f"({domains})[.][a-z0-9_]+", source), "input_source")
            token = b.get("gesture") if kind == "event" else kind
            check(not missing(token), "input_source")
            for event in ("rise", "fall") if kind == "change" else (token,):
                pair = source, kind == "event", event
                check(pair not in seen, "input_duplicate")
                seen.add(pair)
        check(cmd in (*COMMANDS, *ACTIONS), "input_command")
        check(b.get("period", "always") in ("always", "night", "day")
              and engine.number(b.get("sun_angle", -6), -18, 0), "input_period")
        if kind in HELD:
            check(cmd in ("on", "off", "scene", "follow"), "input_held")
        if cmd == "follow":
            check(kind in (*HELD, "change"), "input_held")
        if cmd in ACTIONS:
            check(b.get("effect") in cfg["effects"], "input_action")
        else:
            check(b.get("axis") in ("light", "group", "zone"), "input_target")
            check(b.get("target"), "input_target")
            members = engine.targets(cfg, {b["axis"]: b.get("target")})
            if cmd == "scene":
                check(all(scene(cfg, k, b) for k in members), "input_scene")
            policy = b.get("policy", "next")
            check(policy in POLICIES, "input_policy")
            if policy == "timer":
                check(engine.number(b.get("seconds"), 1, 604800), "input_policy")
        if b.get("meter"):
            check(
                re.fullmatch("sensor[.][a-z0-9_]+", b["meter"])
                and engine.number(b.get("lux"), 0, 1000000)
                and engine.number(b.get("clear_lux", b["lux"]), b["lux"], 1000000)
                and engine.number(b.get("dwell", 0), 0, 3600)
                and b.get("missing_lux", "block") in ("block", "keep"),
                "input_lux",
            )


def scene(cfg, key, b):
    profile = cfg["lights"][key]["profile"]
    return next(
        (
            r
            for r in cfg["profiles"].get(profile, {}).get("rules", [])
            if r["id"] == b.get("scene") and r.get("enabled", True)
        ),
        None,
    )


def matches(b, key, data):
    if b["kind"] == "service" or b.get("entity") != key:
        return False
    old, new = data.get("old_state"), data.get("new_state")
    if (
        not old
        or not new
        or missing(old.state)
        or missing(new.state)
        or old.state == new.state
    ):
        return False
    if any(getattr(s, "attributes", {}).get("restored") for s in (old, new)):
        return False
    if b["kind"] == "event":
        token = (
            new.attributes.get("event_type") if key.startswith("event.") else new.state
        )
        return token == b["gesture"]
    return {old.state, new.state} == {"on", "off"} and b["kind"] in (
        "change",
        "rise" if new.state == "on" else "fall",
    )


def measure_lux(manager, cfg, ts, due):
    """Update every gate, even when no button is pressed. Never queue a gesture."""
    readings = {}
    for b in cfg.get("inputs", []):
        if not b.get("meter") or b["command"] in ("off", "auto", "force", "stop"):
            continue
        low = b["lux"]
        high = b.get("clear_lux", low)
        wait = b.get("dwell", 0)
        fallback = b.get("missing_lux", "block")
        signature = [b["meter"], low, high, wait, fallback]
        prev = manager.lux.get(b["id"], {})
        if prev.get("settings") != signature:
            prev = {}
        try:
            value = float(manager.read(b["meter"]))
            if not isfinite(value) or value < 0:
                value = None
        except (ValueError, TypeError):
            value = None
        stable = prev.get("dark", False)
        deadline = None
        if value is None:
            if fallback == "block":
                stable = False
        elif (stable and value > high) or (not stable and value <= low):
            deadline = prev.get("until") or ts + wait
            if ts >= deadline:
                stable = not stable
                deadline = None
            else:
                due.append(deadline)
        readings[b["id"]] = dict(
            settings=signature, value=value, dark=stable, until=deadline
        )
    manager.lux = readings


def dark(manager, b):
    return not b.get("meter") or manager.lux.get(b["id"], {}).get("dark", False)


def level(manager, cfg, state, k, b):
    cmd = b["command"]
    light = cfg["lights"][k]
    obj = manager.hass.states.get(k)
    binary = k.startswith("switch.") or set(obj.attributes.get("supported_color_modes") or []) == {"onoff"}
    if cmd == "scene":
        rule = scene(cfg, k, b)
        value = rule["overrides"].get(k, rule["level"])
    else:
        previous = state["manual"].get(k, {})
        actual = manager.brightness(k)
        active = previous.get("forced") or actual
        if (
            previous.get("origin")
            and manager.status.get(k, {}).get("source") == "manual"
        ):
            active = previous["level"]
        on = cmd in ("on", "toggle_auto") or (cmd == "force" and not previous.get("forced"))
        if cmd == "toggle":
            on = not active
        elif cmd == "follow":
            on = manager.read(b["entity"]) == "on"
        value = (100 if binary else light["manual"]) if on else 0
    if binary and value not in (0, 100):
        return None
    if value and cmd != "force" and not dark(manager, b):
        return None
    return value


def apply(manager, cfg, state, op, key, data, calendars, ts, enabled, solar=None):
    """Return transient maintained levels, without writing them to storage."""
    held = {}
    bindings = cfg.get("inputs", [])
    disabled = {b["entity"] for b in bindings if b["kind"] != "service"
                and not b.get("source_enabled", True)}
    bindings = [b for b in bindings if b.get("enabled", True)
                and (b["kind"] == "service" or b["entity"] not in disabled)]
    if op == "input":
        engine.check(
            any(b["id"] == key and b["kind"] == "service" for b in bindings),
            "Unknown service input",
        )
    for b in bindings:
        ident, cmd, kind = b["id"], b["command"], b["kind"]
        maintained = kind in HELD
        if maintained:
            position = manager.read(b["entity"])
            if position != kind[6:]:
                manager.input_reports.pop(ident, None)
                continue
        elif not (
            (op == "input" and kind == "service" and ident == key)
            or (op == "trigger" and matches(b, key, data))
        ):
            continue
        origin = ident if kind == "service" else b["entity"]

        def report(result):
            old = manager.input_reports.get(ident, {})
            if not maintained or old.get("result") != result:
                manager.input_reports[ident] = dict(
                    origin=origin, command=cmd, at=ts, result=result
                )

        if not enabled:
            report("inactive")
            continue
        period = b.get("period", "always")
        if period != "always" and not maintained:
            night = solar(b.get("sun_angle", -6)) if solar else None
            if night is None or night != (period == "night"):
                report("condition")
                continue
        if cmd in ACTIONS:
            eid = b["effect"]
            effect = cfg["effects"][eid]
            start = cmd == "start" or (
                cmd == "toggle_action" and eid not in state["sessions"]
            )
            if start and (not effect["enabled"] or not dark(manager, b)):
                report("condition")
                continue
            if start and not any(
                engine.action_level(cfg, effect, k) >= 0
                and engine.gate(
                    light, manager.brightness(k), manager.read(light["guard"])
                )
                == "ready"
                for k, light in cfg["lights"].items()
            ):
                report("skipped")
                continue
            if effect["kind"] == "event":
                if start and eid not in state["sessions"]:
                    engine.session(state, cfg["effects"], eid, True, ts)
                    state["sessions"][eid].update(test=True, end=ts + 30)
                elif not start:
                    state["events"].setdefault(eid, {})["cancel"] = True
                    engine.session(state, cfg["effects"], eid, False, ts)
            else:
                engine.session(state, cfg["effects"], eid, start, ts)
            report("started" if start else "stopped")
            continue
        keys = engine.targets(cfg, {b["axis"]: b["target"]})
        applied = 0
        for k in keys:
            light = cfg["lights"][k]
            if (
                engine.gate(light, manager.brightness(k), manager.read(light["guard"]))
                != "ready"
            ):
                continue
            previous = state.get("manual", {}).get(k, {})
            if cmd == "auto" or (cmd == "toggle_auto" and previous.get("toggle_auto")):
                state["manual"].pop(k, None)
                applied += 1
                continue
            target = level(manager, cfg, state, k, b)
            if target is None:
                continue
            applied += 1
            if maintained:
                held.setdefault(
                    k, dict(level=target, origin=origin, policy=kind, end=0)
                )
                continue
            forced = cmd == "force" and target > 0
            policy = "cancel" if forced else b.get("policy", "next")
            if cmd == "force" and not target:
                policy = "next"
            end = 0
            if policy == "next":
                end = next(
                    (at for at, _ in calendars.get(light["profile"], []) if at > ts), 0
                )
            elif policy == "timer":
                end = ts + b["seconds"]
            elif policy == "immediate":
                end = ts + 1
            engine.manual(state, k, target, end)
            state["manual"][k].update(origin=origin, forced=forced, policy=policy)
            if cmd == "toggle_auto":
                state["manual"][k]["toggle_auto"] = True
            state.setdefault("ordered", {})[k] = ts
        report(
            "applied" if applied == len(keys) else "partial" if applied else "skipped"
        )
    return held
