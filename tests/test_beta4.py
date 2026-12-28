"""Regression cases for forecasts, input normalization and support data."""

import json
from copy import deepcopy
from datetime import datetime, timedelta
from types import SimpleNamespace
from unittest import TestCase

from glm.exceptions import evaluate
from glm.forecast import explain, project
from glm.support import report
from test_engine import LIGHT, ZONE, e, schedule


class BetaFour(TestCase):
    def setUp(self):
        self.cfg = e.initial([LIGHT, "light.another"])
        self.p = self.cfg["profiles"]["access"]
        self.start = datetime(2026, 12, 25, tzinfo=ZONE)
        self.v = dict(
            mode="calendar",
            calendar="calendar.private",
            contains="A1",
            match="exact",
            eve=True,
            enabled=True,
            priority=60,
            name="Private holiday",
            rules=deepcopy(self.p["rules"]),
        )
        self.v["rules"][-1].update(
            day="next", value="1:00", level=5, overrides={LIGHT: 0}
        )
        self.p["variants"] = [self.v]
        self.agenda = {
            "calendar.private": {self.start.date() + timedelta(days=1): ["a1"]}
        }
        e.validate(self.cfg)

    def test_hours(self):
        for value, want in [("1:00", "01:00"), ("0:05", "00:05"), ("23:15", "23:15")]:
            rule = self.v["rules"][-1]
            rule["value"] = value
            e.validate(self.cfg)
            self.assertEqual((rule["value"], rule["day"]), (want, "next"))
        for value in ("24:00", "7:60", "3:0", "-1:00", "", None):
            rule["value"] = value
            with self.assertRaises(ValueError):
                e.validate(self.cfg)

    def test_filter(self):
        node = dict(op="clock", **{"from": "1:00", "to": "9:05"})
        e.validate_filter(node)
        self.assertEqual(node["to"], "09:05")

    def test_matches(self):
        day = self.start.date()
        for mode, needle, expected in [
            ("contains", "A", True),
            ("prefix", "a", True),
            ("suffix", "1", True),
            ("exact", "A1", True),
            ("exact", "A", False),
            ("exact", "", True),
            ("suffix", "A", False),
        ]:
            v = dict(self.v, match=mode, contains=needle)
            self.assertEqual(evaluate(v, day, self.agenda), expected)
            self.assertEqual(
                evaluate(dict(v, absent=True), day, self.agenda), not expected
            )
            self.assertIsNone(evaluate(dict(v, absent=True), day, {}))
        self.v.pop("match")
        self.v["contains"] = "A"
        self.assertTrue(evaluate(self.v, day, self.agenda))

    def test_explanation(self):
        self.p["variants"].append(dict(self.v, name="Tie"))
        self.p["variants"].append(
            dict(self.v, name="Disabled", priority=100, enabled=False)
        )
        self.assertEqual(
            explain(self.p, self.start.date(), self.agenda)["winner"], self.v["name"]
        )
        self.assertTrue(explain(self.p, self.start.date(), {})["uncertain"])

    def test_overnight(self):
        before = deepcopy(self.cfg)
        result = project(
            self.cfg,
            (40, -3, 0),
            self.agenda,
            self.start,
            self.start + timedelta(days=7),
            list(self.cfg["lights"]),
        )
        self.assertEqual(self.cfg, before)
        at = (self.start + timedelta(hours=25)).timestamp()
        rows = [r for r in result["rows"] if r["start"] == at]
        self.assertEqual({r["level"] for r in rows}, {0, 5})
        self.assertEqual(rows[0]["origin"], "2026-12-25")
        for r in result["rows"]:
            local = datetime.fromtimestamp(r["start"], ZONE)
            events = schedule.build(self.cfg, local, (40, -3, 0), self.agenda)["access"]
            for key in r["lights"]:
                self.assertEqual(
                    e.resolve(self.cfg, {}, key, events, r["start"])["level"],
                    r["level"],
                )

    def test_redaction(self):
        m = SimpleNamespace(
            cfg=self.cfg,
            mode="observe",
            healthy=True,
            ready=True,
            duration=2,
            errors=0,
            last_cycle=self.start,
            agenda=SimpleNamespace(days=self.agenda, failed=set()),
            log=[],
            status={
                LIGHT: dict(actual=2, authority="secret", delivery={"error": "secret"})
            },
        )
        output = report(m, self.start, self.start + timedelta(days=1), "beta", "ha")
        for secret in ("secret", LIGHT, "calendar.private", "A1", "Private holiday"):
            self.assertNotIn(secret, json.dumps(output))
        self.assertEqual(output["lights"]["light1"]["decision"]["actual"], 2)
