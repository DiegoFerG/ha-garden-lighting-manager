"""Calendar, exception precedence and fade regression tests."""

from copy import deepcopy
from datetime import datetime, timedelta
from unittest import IsolatedAsyncioTestCase

import test_runtime
from glm.exceptions import index_events, program_for
from test_engine import LIGHT, ZONE, e


class Exceptions(IsolatedAsyncioTestCase):
    asyncSetUp = test_runtime.ManagerTests.asyncSetUp

    def plan(self, **kwargs):
        config = deepcopy(self.m.cfg)
        profile = config["profiles"]["access"]
        v = dict(
            name="Holiday",
            enabled=True,
            priority=60,
            days=[],
            rules=deepcopy(profile["rules"]),
            **kwargs,
        )
        profile["variants"] = [v]
        return config, profile, v

    def test_priority_and_dates(self):
        cfg, p, v = self.plan(
            mode="date", start="2024-12-18", until="2025-01-03", annual=True
        )
        day = self.now.date()
        weekly = dict(name="Weekend", days=[4, 5], enabled=True, rules=v["rules"])
        single = dict(
            v, name="Single", start=day.isoformat(), until="", annual=False, priority=70
        )
        p["variants"] = [weekly, v, single]
        e.validate(cfg)
        self.assertIs(program_for(p, day, {}), single)
        single["priority"] = 60
        self.assertIs(program_for(p, day, {}), v)
        self.assertIs(program_for(p, day.replace(year=2027, month=1, day=3), {}), v)
        self.assertIs(program_for(p, day.replace(year=2027, month=1, day=4), {}), p)
        single["enabled"] = v["enabled"] = False
        self.assertIs(program_for(p, day, {}), weekly)

    def test_bad_values(self):
        for params in [
            dict(mode="date", start="2026-02-29"),
            dict(mode="calendar", calendar="sensor.test"),
            dict(mode="date", start="2026-02-28", until="2026-02-22"),
        ]:
            with self.assertRaises(ValueError):
                e.validate(self.plan(**params)[0])
        for bad in [
            dict(transition=-1),
            dict(transitions={LIGHT: 301}),
            dict(transitions={"light.other": 2}),
        ]:
            cfg = deepcopy(self.m.cfg)
            cfg["profiles"]["access"]["rules"][0].update(bad)
            with self.assertRaises(ValueError):
                e.validate(cfg)

    def test_midnight_and_timezone(self):
        start = datetime(2026, 12, 17, tzinfo=ZONE)
        days = index_events(
            [
                dict(
                    start="2026-12-17T23:30:00+00:00",
                    end="2026-12-19T00:00:00+01:00",
                    summary="Test",
                ),
                dict(start="2026-12-18", end="2026-12-20", summary="Trip"),
            ],
            start,
            start + timedelta(days=6),
        )
        self.assertEqual(list(days.values()), [["test", "trip"], ["trip"]])

    async def test_eve_and_cache(self):
        cfg, p, v = self.plan(
            mode="calendar", calendar="calendar.test", contains="Festivo", eve=True
        )
        v["rules"][-1].update(day="next", value="02:00")
        self.call.return_value = {
            "calendar.test": {
                "events": [
                    dict(start="2026-12-20", end="2026-12-21", summary="FESTIVO local")
                ]
            }
        }
        await self.m.run("save", 0, cfg)
        await self.m.run()
        self.call.assert_awaited_once()
        self.assertEqual(self.call.await_args.args[:2], ("calendar", "get_events"))
        self.assertEqual(self.m.status[LIGHT]["program"], "Holiday")
        self.now = self.now.replace(day=20, hour=1)
        await self.m.run()
        self.assertEqual(self.m.status[LIGHT]["level"], 15)
        self.now = self.now.replace(hour=2)
        await self.m.run()
        self.assertEqual(self.m.status[LIGHT]["level"], 0)
        self.now = self.now.replace(hour=12)
        await self.m.run()
        self.assertIsNone(self.m.status[LIGHT]["program"])

    async def test_offline(self):
        cfg, _, _ = self.plan(mode="calendar", calendar="calendar.test")
        self.call.side_effect = TimeoutError()
        with self.assertLogs(level="WARNING"):
            await self.m.run("save", 0, cfg)
        self.assertIsNone(self.m.status[LIGHT]["program"])
        self.assertIn("calendar.test", self.m.agenda.failed)
        self.now += timedelta(seconds=61)
        self.call.side_effect = None
        self.call.return_value = {"calendar.test": {"events": []}}
        await self.m.run()
        self.assertFalse(self.m.agenda.failed)

    async def test_fades(self):
        cfg = deepcopy(self.m.cfg)
        rule = cfg["profiles"]["access"]["rules"][2]
        rule.update(transition=12, transitions={LIGHT: 0})
        cfg["lights"][LIGHT]["live"] = True
        await self.m.run("save", 0, cfg)
        await self.m.run("mode", "control")
        self.assertEqual(self.call.await_args.args[2]["transition"], 0)
        cfg = deepcopy(self.m.cfg)
        cfg["profiles"]["access"]["rules"][2]["transitions"].clear()
        await self.m.run("save", 2, cfg)
        self.assertEqual(self.call.await_args.args[2]["transition"], 12)
        await self.m.run("session", "arrival", True)
        self.assertEqual(self.m.status[LIGHT]["transition"], 3)
        await self.m.run("session", "arrival", False)
        self.assertEqual(self.m.status[LIGHT]["transition"], 12)
        self.hass.states[LIGHT].attributes["supported_features"] = 0
        await self.m.run("manual", LIGHT, 100)
        self.assertNotIn("transition", self.call.await_args.args[2])

    def extended(self):
        def tomorrow(name, absent=False):
            return dict(
                mode="calendar", calendar="calendar." + name, eve=True, absent=absent
            )

        criteria = dict(
            op="and",
            items=[
                dict(
                    op="or",
                    items=[dict(mode="weekly", days=[4, 5]), tomorrow("holidays")],
                ),
                tomorrow("first", True),
                tomorrow("second", True),
            ],
        )
        cfg, p, v = self.plan(mode="combined", criteria=criteria)
        v["rules"][-1].update(day="next", value="02:00")
        return e.validate(cfg), p, v

    def test_work_combinations(self):
        from glm.exceptions import calendars

        cfg, p, v = self.extended()
        self.assertEqual(
            calendars(cfg), {"calendar.first", "calendar.second", "calendar.holidays"}
        )
        for d in range(14, 21):
            day = self.now.date().replace(day=d)
            tomorrow = day + timedelta(days=1)
            for mask in range(8):
                agenda = {
                    key: ({tomorrow: ["event"]} if mask & (1 << i) else {})
                    for i, key in enumerate(
                        ["calendar.holidays", "calendar.first", "calendar.second"]
                    )
                }
                expected = (day.weekday() in (4, 5) or mask == 1) and not mask & 6
                self.assertIs(
                    program_for(p, day, agenda), v if expected else p, (d, mask)
                )

    def test_unknown_and_negation(self):
        _, p, v = self.extended()
        day = self.now.date()
        agenda = {"calendar.first": {}}
        self.assertIs(program_for(p, day, agenda), p)
        v["criteria"] = {
            "op": "not",
            "items": [dict(mode="calendar", calendar="calendar.second")],
        }
        self.assertIs(program_for(p, day, agenda), p)
        agenda["calendar.second"] = {}
        self.assertIs(program_for(p, day, agenda), v)

    def test_nested_dates_and_filter(self):
        cfg, p, v = self.extended()
        day = self.now.date()
        v["criteria"]["items"][1]["contains"] = "TRABAJO"
        agenda = {
            "calendar.first": {day + timedelta(days=1): ["descanso"]},
            "calendar.second": {},
        }
        self.assertIs(program_for(p, day, agenda), v)
        v["criteria"]["items"].append(
            dict(op="not", items=[dict(mode="date", start=day.isoformat())])
        )
        e.validate(cfg)
        self.assertIs(program_for(p, day, agenda), p)
        for bad in [
            dict(op="and", items=[]),
            dict(op="x", items=[{}]),
            dict(op="or", items=[dict(mode="weekly", days=[8])]),
            dict(op="not", items=[dict(mode="calendar", calendar="light.x")]),
        ]:
            v["criteria"] = bad
            with self.assertRaises(ValueError):
                e.validate(cfg)

    async def test_combined_overnight(self):
        cfg, _, _ = self.extended()
        self.call.return_value = {
            k: {"events": []}
            for k in ("calendar.first", "calendar.second", "calendar.holidays")
        }
        await self.m.run("save", 0, cfg)
        self.assertEqual(self.call.await_count, 3)
        self.now = self.now.replace(day=20, hour=1)
        await self.m.run()
        self.assertEqual(self.m.status[LIGHT]["level"], 15)
        self.assertEqual(self.m.status[LIGHT]["program"], "Holiday")
        self.now += timedelta(hours=1)
        await self.m.run()
        self.assertEqual(self.m.status[LIGHT]["level"], 0)
