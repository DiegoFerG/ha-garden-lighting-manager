"""Weekly cycles start on the selected local day, including overnight cuts."""

from copy import deepcopy
from datetime import datetime
from unittest import TestCase

from test_engine import LIGHT, ZONE, e, schedule


class Weekly(TestCase):
    def setUp(self):
        self.cfg = e.initial([LIGHT])
        profile = self.cfg["profiles"]["access"]
        self.variant = dict(
            name="Late", days=[4, 5], enabled=True, rules=deepcopy(profile["rules"])
        )
        self.variant["rules"][-1].update(day="next", value="02:00")
        self.variant["rules"][-2]["overrides"][LIGHT] = 35
        profile["variants"] = [self.variant]
        self.profile = profile

    def result(self, month, day, hour, minute=0, fold=0, state=None):
        now = datetime(2026, month, day, hour, minute, tzinfo=ZONE, fold=fold)
        events = schedule.build(e.validate(self.cfg), now, (40, -3, 0))["access"]
        return e.resolve(self.cfg, state or {}, LIGHT, events, now.timestamp())

    def test_midnight_and_fallback(self):
        for day in (18, 21):
            self.assertEqual(self.result(12, day, 0, 14)["level"], 15)
            self.assertEqual(self.result(12, day, 0, 15)["level"], 0)
        for day in (19, 20):
            r = self.result(12, day, 1, 59)
            self.assertEqual(
                (r["program"], r["level"], r["next_level"]), ("Late", 35, 0)
            )
            self.assertEqual(datetime.fromtimestamp(r["upcoming"][0], ZONE).hour, 2)
            self.assertEqual(self.result(12, day, 2)["level"], 0)
        self.assertIsNone(self.result(12, 20, 12)["program"])
        self.variant["enabled"] = False
        self.assertEqual(self.result(12, 20, 1)["level"], 0)

    def test_dst(self):
        self.assertEqual(self.result(3, 29, 1, 59)["level"], 35)
        self.assertEqual(self.result(3, 29, 3)["level"], 0)
        for fold in (0, 1):
            self.assertEqual(self.result(10, 25, 2, 10, fold)["level"], 0)

    def test_single_clock_next_day(self):
        self.variant["rules"] = self.variant["rules"][-1:]
        self.variant["rules"][0]["level"] = 42
        self.assertEqual(self.result(12, 19, 2)["level"], 42)
        self.variant["rules"][0]["day"] = "same"
        self.assertEqual(self.result(12, 18, 2)["level"], 42)

    def test_conflicts(self):
        for days in ([], [7], [-1], [True], [5, 5]):
            with self.assertRaises(ValueError):
                e.validate(
                    dict(
                        self.cfg,
                        profiles={
                            "access": dict(
                                self.profile, variants=[dict(self.variant, days=days)]
                            )
                        },
                    )
                )
        other = deepcopy(self.variant)
        self.profile["variants"].append(other)
        with self.assertRaises(ValueError):
            e.validate(self.cfg)
        other["enabled"] = False
        e.validate(self.cfg)
        self.variant["rules"][-1]["day"] = "same"
        with self.assertRaises(ValueError):
            e.validate(self.cfg)

    def test_temporary_across_midnight(self):
        state = {}
        e.session(
            state,
            self.cfg["effects"],
            "arrival",
            True,
            datetime(2026, 12, 19, 23, 55, tzinfo=ZONE).timestamp(),
        )
        r = self.result(12, 20, 0, 5, state=state)
        self.assertEqual((r["level"], r["scheduled"], r["program"]), (75, 35, "Late"))
        e.session(state, self.cfg["effects"], "arrival", False, 0)
        self.assertEqual(self.result(12, 20, 0, 6, state=state)["level"], 35)

    def test_inherit_style(self):
        source = self.profile["rules"][-2]
        source.update(icon="mdi:star", icon_color="#112233")
        local = self.variant["rules"][-2]
        local.update(icon="mdi:home")
        self.assertEqual(self.result(12, 19, 1)["scene_icon"], "mdi:home")
        self.variant["inherit_icons"] = True
        source["name"] = "Renamed"
        result = self.result(12, 19, 1)
        self.assertEqual(result["scene_icon"], "mdi:star")
        self.assertEqual(result["scene_icon_color"], "#112233")
        self.assertEqual(result["level"], 35)
        local["appearance_from"] = ""
        self.assertEqual(self.result(12, 19, 1)["scene_icon"], "mdi:home")
        local["appearance_from"] = "night"
        self.profile["rules"].remove(source)
        self.assertEqual(self.result(12, 19, 1)["scene_icon"], "mdi:home")
        self.profile["rules"].insert(-1, source)
        self.assertEqual(self.result(12, 19, 1)["scene_icon"], "mdi:star")
