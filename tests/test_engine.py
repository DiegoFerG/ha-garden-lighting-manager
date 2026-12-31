"""Regression cases for the preview engine, independent of HA."""

import sys
import types
import unittest
from copy import deepcopy
from datetime import datetime, time
from pathlib import Path
from zoneinfo import ZoneInfo

path = (
    Path(__file__).resolve().parents[1]
    / "custom_components"
    / "global_lighting_manager"
)
module = types.ModuleType("glm")
module.__path__ = [str(path)]
sys.modules["glm"] = module
from glm import engine as e  # noqa: E402
from glm import schedule

LIGHT = "light.demo"
ZONE = ZoneInfo("Europe/Madrid")
DAY = datetime(2026, 12, 19, tzinfo=ZONE)


def calendar(cfg, day, sunrise, sunset, dark):
    def solar(date, kind, value):
        at = {"sunrise": sunrise, "sunset": sunset, "descending": dark}[kind]
        if not at:
            return None
        return datetime.combine(date, time.fromisoformat(at), ZONE).timestamp()

    return e.timeline(cfg["profiles"]["access"], day, solar)


class Regression(unittest.TestCase):
    def setUp(self):
        self.c = e.validate(e.initial([LIGHT]))
        self.s = {}

    def test_switch_gesture_solar_auto(self):
        for key in ("switch.projector", LIGHT):
            cfg = e.initial([key])
            cfg["lights"][key].update(live=True, manual=75)
            binding = dict(id="press", kind="event", entity="event.key", gesture="single_push",
                           command="toggle_auto", axis="light", target=key, period="night")
            cfg["inputs"] = [binding]
            e.validate(cfg)
            obj = types.SimpleNamespace(attributes={})
            manager = types.SimpleNamespace(
                hass=types.SimpleNamespace(states={key: obj}), input_reports={},
                read=lambda k: None, brightness=lambda k: 10, status={})
            state = {"manual": {}, "sessions": {}}

            def press(night):
                data = dict(old_state=types.SimpleNamespace(state="a", attributes={}),
                            new_state=types.SimpleNamespace(state="b", attributes={"event_type": "single_push"}))
                e.inputs.apply(manager, cfg, state, "trigger", "event.key", data, {}, 1, True,
                               solar=lambda angle: night)

            press(False)
            press(None)
            self.assertFalse(state["manual"])
            press(True)
            self.assertEqual(state["manual"][key]["level"], 100 if key.startswith("switch.") else 75)
            press(False)
            self.assertIn(key, state["manual"])
            press(True)
            self.assertNotIn(key, state["manual"])
            binding["period"] = "always"
            press(False)
            self.assertIn(key, state["manual"])
            press(False)
            self.assertFalse(state["manual"])

    def test_existing_action_switch(self):
        from types import SimpleNamespace
        from unittest.mock import patch

        modules = {
            "homeassistant.components.switch": SimpleNamespace(SwitchEntity=object),
            "homeassistant.core": SimpleNamespace(callback=lambda fn: fn),
            "glm.runtime": SimpleNamespace(DOMAIN="glm"),
        }
        with patch.dict(sys.modules, modules):
            from glm.switch import Effect

        manager = SimpleNamespace(
            cfg=self.c,
            entry=SimpleNamespace(entry_id="home", title="Garden"),
            data={"state": self.s},
        )
        switch = Effect(manager, "arrival")
        self.assertEqual(switch._attr_unique_id, "home_effect_arrival")
        self.assertTrue(switch.extra_state_attributes["quick_visible"])
        effect = self.c["effects"]["arrival"]
        effect.update(name="Welcome", icon="mdi:home", quick_visible=False)
        e.session(self.s, self.c["effects"], "arrival", True, 2)
        self.assertTrue(switch.is_on)
        self.assertTrue(switch.available)
        self.assertEqual(switch.name, "GLM Garden Welcome")
        self.assertEqual(switch.icon, "mdi:home")
        self.assertEqual(switch.extra_state_attributes["entry_id"], "home")
        self.assertFalse(switch.extra_state_attributes["quick_visible"])
        self.assertEqual(
            Effect(manager, "arrival")._attr_unique_id, switch._attr_unique_id
        )
        del self.c["effects"]["arrival"]
        self.assertFalse(switch.available)
        self.assertFalse(switch.extra_state_attributes["quick_visible"])

    def test_presentation_is_independent(self):
        rules = self.c["profiles"]["access"]["rules"]
        other = deepcopy(self.c["profiles"]["access"])
        self.c["profiles"]["second"] = other
        other["rules"][0].update(icon="mdi:star")
        events = [(1, rules[0]), (5, rules[1])]
        before = e.resolve(self.c, self.s, LIGHT, events, 3)
        rules[0].update(icon="mdi:weather-sunny", icon_color="#ffcc00")
        rules[1].update(icon="mdi:moon", icon_color="#112233")
        effect = self.c["effects"]["arrival"]
        effect.update(icon="mdi:home", quick_visible=False, display_order=100)
        e.validate(self.c)
        after = e.resolve(self.c, self.s, LIGHT, events, 3)
        for key in ("level", "transition", "upcoming", "next_level", "scheduled"):
            self.assertEqual(before[key], after[key])
        self.assertEqual(after["scene_icon"], "mdi:weather-sunny")
        self.assertEqual(after["next_icon_color"], "#112233")
        self.c["lights"][LIGHT]["profile"] = "second"
        other_events = [(1, other["rules"][0])]
        second = e.resolve(self.c, self.s, LIGHT, other_events, 3)
        self.assertEqual(second["scene_icon"], "mdi:star")
        self.assertIsNone(second["next_icon"])
        e.session(self.s, self.c["effects"], "arrival", True, 2)
        self.assertEqual(e.resolve(self.c, self.s, LIGHT, events, 3)["level"], 75)
        for key, value in (
            ("display_order", -1),
            ("quick_visible", 1),
            ("icon", "html"),
            ("icon_color", "url(x)"),
        ):
            invalid = deepcopy(self.c)
            invalid["effects"]["arrival"][key] = value
            with self.assertRaises(ValueError):
                e.validate(invalid)

    def test_solar_24(self):
        for rise, setting, dark, rows in [
            (
                "08:34:37",
                "17:48:50",
                "18:20:29",
                "00:00:00:3 00:14:59:3 00:15:00:4 04:30:00:4 08:03:00:4 08:34:36:4 08:34:37:0 13:30:00:0 17:48:49:0 17:48:50:1 18:00:00:1 18:20:00:1 18:20:29:2 18:21:00:2 21:00:00:2 23:14:59:2 23:15:00:3 23:59:59:3",
            ),
            ("06:45", "21:50", "22:25", "19:00:00:0 21:50:00:1 22:10:00:1 22:30:00:2"),
            ("06:45", "22:50", "23:40", "23:15:00:3 23:40:00:3"),
        ]:
            events = calendar(self.c, DAY, rise, setting, dark)
            for x in rows.split():
                clock, index = x.rsplit(":", 1)
                ts = datetime.combine(DAY, time.fromisoformat(clock), ZONE).timestamp()
                r = e.resolve(self.c, self.s, LIGHT, events, ts)
                self.assertEqual(
                    (r["scene"], r["level"]),
                    [
                        ("Day", 0),
                        ("Twilight", 5),
                        ("Evening", 50),
                        ("Night", 15),
                        ("After midnight", 0),
                    ][int(index)],
                    x,
                )

    def verify(self, minute, scene, mode, brightness, remaining=None):
        e.expire(self.s, self.c, minute * 60)
        rule = self.c["profiles"]["access"]["rules"][scene]
        r = e.resolve(self.c, self.s, LIGHT, [(0, rule)], minute * 60)
        actual = {
            "profile": 0,
            "hold": 4,
            "manual": 2 if r["level"] else 1,
            "arrival": 3,
        }[r["source"]]
        self.assertEqual((actual, r["level"]), (mode, brightness), str(minute))
        if remaining is not None:
            self.assertEqual((r.get("end", minute * 60) - minute * 60) / 60, remaining)
        return r["level"]

    def test_priority_40(self):
        rows = """0 reset 0 0 0
1 wait 1 0 5
35 wait 2 0 50
40 toggle 2 1 0
50 wait 3 1 0
55 start 3 3 75
60 cancel 3 1 0
65 toggle 3 2 100
70 toggle 3 1 0
75 auto 3 0 15
80 cut 4 0 0
85 toggle 4 2 100
90 dawn 0 0 0
100 reset 2 0 50
105 start 2 3 75
119 wait 2 3 75
120 wait 2 0 50
130 start 2 3 75
135 wait 3 3 75
145 wait 3 0 15
150 start 3 3 75
155 cut 4 3 75
165 wait 4 0 0
170 start 4 3 75
175 cancel 4 0 0
180 reset 2 0 50
185 start 2 3 75
190 toggle 2 1 0
200 wait 2 1 0
205 dawn 0 0 0
210 on 0 2 100
215 start 0 3 75
220 cancel 0 2 100
225 off 0 1 0
230 auto 0 0 0
235 reset 3 0 15
240 on 3 2 100
245 start 3 3 75
250 cut 4 3 75
260 wait 4 0 0"""
        last = 0
        for line in rows.splitlines():
            clock, act, scene, mode, target = line.split()
            ts = int(clock) * 60
            if act == "reset":
                self.s = {}
            elif act in ("start", "cancel"):
                e.session(self.s, self.c["effects"], "arrival", act == "start", ts)
            elif act in ("on", "off", "toggle", "auto"):
                level = {
                    "on": 100,
                    "off": 0,
                    "toggle": 0 if last else 100,
                    "auto": None,
                }[act]
                e.manual(self.s, LIGHT, level, 0)
            elif act in ("cut", "dawn") and LIGHT in self.s["manual"]:
                rec = self.s["manual"][LIGHT]
                if act == "dawn" or rec["level"]:
                    rec["end"] = ts
            last = self.verify(int(clock), int(scene), int(mode), int(target))

    def test_recovery_30(self):
        for i, b in enumerate([0, 5, 50, 15, 0]):
            self.verify(100, i, 0, b, 0)
        # scene, base, stored brightness, now, arrival end, manual end, result, target, remaining
        rows = [
            (2, 1, 0, 100, 0, 200, 1, 0, 0),
            (2, 2, 100, 100, 0, 200, 2, 100, 0),
            (0, 1, 0, 210, 0, 200, 0, 0, 0),
            (4, 2, 100, 210, 0, 200, 0, 0, 0),
            (2, 0, 50, 105, 115, 0, 3, 75, 10),
            (2, 0, 50, 114, 115, 0, 3, 75, 1),
            (2, 0, 50, 115, 115, 0, 0, 50, 0),
            (3, 0, 50, 130, 115, 0, 0, 15, 0),
            (4, 0, 15, 130, 115, 0, 0, 0, 0),
            (2, 1, 0, 105, 115, 200, 3, 75, 10),
            (2, 1, 0, 120, 115, 200, 1, 0, 0),
            (4, 2, 100, 110, 115, 105, 3, 75, 5),
            (4, 2, 100, 120, 115, 105, 0, 0, 0),
            (3, 4, 50, 100, 0, 0, 4, 50, 0),
            (2, 4, 0, 100, 0, 0, 4, 0, 0),
            (0, 4, 75, 100, 0, 0, 4, 75, 0),
            (3, 4, 50, 105, 115, 0, 3, 75, 10),
            (3, 4, 50, 120, 115, 0, 4, 50, 0),
        ]
        for scene, base, level, now, end, until, mode, target, left in rows:
            self.s = {"hold": {LIGHT: level}}
            self.c["lights"][LIGHT]["enabled"] = base != 4
            if base in (1, 2):
                e.manual(self.s, LIGHT, level, until * 60)
            if end:
                e.session(self.s, self.c["effects"], "arrival", True, (end - 15) * 60)
            self.verify(now, scene, mode, target, left)
        for enabled, scene, seq, level, arrive, mode, target in [
            (True, 2, 2, 0, False, 1, 0),
            (True, 4, 2, 100, False, 2, 100),
            (True, 2, 2, 0, True, 1, 0),
            (True, 2, 6, 100, True, 2, 100),
            (False, 2, 2, 0, False, 4, 0),
            (False, 4, 2, 100, False, 4, 100),
            (True, 2, 1, 0, False, 0, 50),
        ]:
            self.c["lights"][LIGHT]["enabled"] = enabled
            self.s = {
                "sessions": {},
                "manual": {},
                "hold": {},
                "history": {LIGHT: [1, 100]},
            }
            if arrive:
                e.session(self.s, self.c["effects"], "arrival", True, 6000)
            stamp = 6100 if seq > 1 else 100
            e.reconcile(
                self.s,
                LIGHT,
                self.c["lights"][LIGHT],
                f"{seq}:{stamp}:{level}",
                datetime.fromtimestamp(6300, ZONE),
                [],
                (40, -3, 0),
            )
            self.verify(105, scene, mode, target, 0)

    def test_movie(self):
        ids = ["light.a", "light.b", "light.c", "light.d"]
        c = e.initial(ids)
        arrival = c["effects"]["arrival"]
        arrival.update(all=False, targets={ids[2]: 50, ids[3]: 75})
        c["effects"]["movie"] = dict(
            arrival,
            kind="ambient",
            priority=60,
            duration=180,
            all=True,
            targets=dict(zip(ids, [5, 0, 0, 10])),
        )
        e.validate(c)

        def levels(now):
            e.expire(self.s, c, now)
            r = dict(
                name="night",
                level=15 if now >= 4500 else 50,
                overrides=dict(zip(ids, [25, 5, 35])),
            )
            return [e.resolve(c, self.s, k, [(0, r)], now)["level"] for k in ids]

        self.assertEqual(levels(0), [25, 5, 35, 50])
        e.session(self.s, c["effects"], "movie", True, 600)
        self.assertEqual(levels(600), [5, 0, 0, 10])
        e.session(self.s, c["effects"], "arrival", True, 1800)
        self.assertEqual(levels(1800), [5, 0, 50, 75])
        e.session(self.s, c["effects"], "arrival", True, 1900)
        self.assertEqual(self.s["sessions"]["arrival"]["end"], 2700)
        e.manual(self.s, ids[3], 0, 2100)
        self.assertEqual(levels(2000), [5, 0, 50, 0])
        e.session(self.s, c["effects"], "arrival", False, 2100)
        self.assertEqual(levels(2100), [5, 0, 0, 10])
        self.assertEqual(levels(4500), [5, 0, 0, 10])
        e.session(self.s, c["effects"], "movie", False, 6300)
        self.assertEqual(levels(6300), [25, 5, 35, 15])

    def test_sun_and_dst(self):
        for day in (
            DAY,
            DAY.replace(month=3, day=29),
            DAY.replace(month=10, day=25),
            DAY.replace(month=6),
        ):
            events = schedule.build(self.c, day, (40, -3, 0))["access"]
            current = [
                r["id"]
                for at, r in events
                if datetime.fromtimestamp(at, ZONE).date() == day.date()
            ]
            self.assertEqual(current, ["cut", "day", "dusk", "dark", "night"])
            self.assertGreater(
                schedule.expiry(0, day, events, (40, -3, 0)), day.timestamp()
            )

    def test_guard(self):
        l = self.c["lights"][LIGHT]
        self.assertEqual(e.gate(l, 0, None), "observe")
        l.update(live=True, guard="sensor.controller", required="HA")
        for state in (None, "unknown", "unavailable", "PLC", "discrepancy"):
            self.assertEqual(e.gate(l, 0, state), "blocked")
        self.assertEqual(e.gate(l, 0, "HA"), "ready")
        self.assertEqual(e.gate(l, None, "HA"), "unavailable")

    def test_invalid(self):
        for field, bad in [
            ("profile", "gone"),
            ("guard", "light.invalid"),
            ("minimum", 120),
            ("live", "true"),
        ]:
            c = deepcopy(self.c)
            c["lights"][LIGHT][field] = bad
            with self.assertRaises(ValueError):
                e.validate(c)

    def test_old_local(self):
        now = DAY.replace(hour=15)
        state = {"manual": {}, "sessions": {}}
        e.reconcile(
            state,
            LIGHT,
            self.c["lights"][LIGHT],
            f"4:{int(DAY.timestamp())}:100",
            now,
            [],
            (40, -3, 0),
        )
        self.assertFalse(state["manual"])
        with self.assertRaises(ValueError):
            e.reconcile(
                state, LIGHT, self.c["lights"][LIGHT], "0:0:0", now, [], (40, -3, 0)
            )

    def test_selective_block_and_future_light(self):
        key = "light.other"
        self.c["lights"][key] = deepcopy(self.c["lights"][LIGHT])
        effects = self.c["effects"]
        effects["movie"] = dict(
            effects["arrival"],
            priority=60,
            duration=0,
            level=0,
            kind="ambient",
            targets={},
            exceptions={"arrival": [LIGHT]},
        )
        e.validate(self.c)
        e.session(self.s, effects, "movie", True, 1)
        e.session(self.s, effects, "arrival", True, 2)
        self.assertEqual(e.resolve(self.c, self.s, LIGHT, [], 2)["level"], 0)
        self.assertEqual(e.resolve(self.c, self.s, key, [], 2)["level"], 75)
        effects["movie"]["targets"][LIGHT] = -1
        self.assertEqual(e.resolve(self.c, self.s, LIGHT, [], 2)["level"], 75)
        effects["movie"]["blocked"] = ["arrival"]
        self.assertEqual(e.resolve(self.c, self.s, key, [], 2)["level"], 0)

    def test_disablement_and_deletion(self):
        effects = self.c["effects"]
        e.session(self.s, effects, "arrival", True, 1)
        effects["arrival"]["enabled"] = False
        e.expire(self.s, self.c, 2)
        self.assertFalse(self.s["sessions"])
        effects["arrival"]["enabled"] = True
        e.session(self.s, effects, "arrival", True, 3)
        del effects["arrival"]
        e.expire(self.s, self.c, 4)
        self.assertFalse(self.s["sessions"])
