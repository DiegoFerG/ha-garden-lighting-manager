"""Accounting and read-only diagnosis with a deterministic clock."""

from datetime import timedelta
from types import SimpleNamespace as NS
from unittest import TestCase

from test_engine import DAY, LIGHT, e  # isort: skip

from glm.energy import Ledger, collect, reading  # noqa: E402


def row(**kw):
    return dict(
        dict(
            w=12,
            power="sensor.w",
            kwh=None,
            energy=None,
            level=50,
            on=True,
            until=0,
            scopes=["zones/a", "groups/b", "profiles/c"],
            settings={"alerts": True, "seconds": 60},
        ),
        **kw,
    )


class EnergyTests(TestCase):
    def setUp(self):
        self.book = Ledger()
        self.now = DAY

    def add(self, seconds=30, **kw):
        self.now += timedelta(seconds=seconds)
        self.book.sample(self.now, {LIGHT: row(**kw)})
        return self.book.live[LIGHT]

    def test_hours_and_periods(self):
        self.now -= timedelta(seconds=45)
        self.add()
        self.add()
        data = self.book.report(self.now)
        for key in ["all", LIGHT, "zones/a", "groups/b", "profiles/c"]:
            self.assertAlmostEqual(data["previous"][key]["estimated"], 0.00005)
            self.assertAlmostEqual(data["current"][key]["hours"], 15 / 3600)
        for period, total in self.book.totals(self.now).items():
            expected = self.book.report(self.now, period)["current"]["all"]
            for field in ("partial", "hours", "measured", "estimated"):
                self.assertEqual(expected[field], total[field])
        for period in ("week", "month", "year"):
            self.assertAlmostEqual(
                self.book.report(self.now, period)["current"]["all"]["estimated"],
                0.0001,
            )
        self.add(seconds=1000)
        self.assertAlmostEqual(self.book.data["total"], 0.0001)
        self.assertTrue(self.book.report(self.now)["current"]["all"]["partial"])

    def test_reset_unavailable_restart(self):
        for val in (10, 10.5, 0, 0.2, None, 14):
            self.add(energy="sensor.e", kwh=val)
        self.assertAlmostEqual(self.book.data["total"], 0.7)
        self.assertTrue(self.book.report(self.now)["current"]["all"]["missing"])
        self.book = Ledger(self.book.data)
        self.add(energy="sensor.e", kwh=20)
        self.assertAlmostEqual(self.book.data["total"], 0.7)

    def test_shared(self):
        for n in (1, 2):
            r = row(energy="sensor.common", kwh=n)
            self.book.sample(
                DAY + timedelta(seconds=30 * n), {LIGHT: r, "light.two": r}
            )
        cur = self.book.report(DAY + timedelta(seconds=60))["current"]
        self.assertEqual(cur["zones/a"]["measured"], 1)
        self.assertEqual(cur["all"]["measured"], 1)
        self.assertEqual(cur[LIGHT]["valid"], 0)
        self.assertEqual(self.book.watts, 12)
        self.assertEqual(self.book.live[LIGHT]["reason"], "shared")

    def test_alarm_and_recovery(self):
        self.assertEqual(self.add()["reason"], "transition")
        for _ in range(6):
            self.add()
        self.assertEqual(self.add(w=20)["reason"], "pending")
        self.add(w=20)
        self.assertTrue(self.add(w=20)["alarm"])
        self.assertEqual(self.add(w=20)["expected"], 12)
        self.assertEqual(len(self.book.data["events"]), 1)
        self.assertFalse(self.add()["alarm"])
        self.assertEqual(
            self.add(w=0, until=self.now.timestamp() + 100)["reason"], "transition"
        )
        self.assertEqual(self.add(w=None)["reason"], "missing")
        self.assertEqual(self.add(level=None)["reason"], "offline")
        for _ in range(4):
            r = self.add(w=0, settings={"alerts": True, "seconds": 60, "mute": True})
        self.assertEqual(r["reason"], "low")
        self.assertFalse(r["alarm"])
        self.assertEqual(self.add(level=20)["reason"], "transition")
        self.assertEqual(self.add(level=20)["reason"], "learning")

    def test_optional_switch(self):
        cfg = e.initial([LIGHT])
        for setting in (True, False):
            cfg["energy"] = setting
            self.assertIs(e.validate(cfg)["energy"], setting)
        cfg["energy"] = "off"
        with self.assertRaises(ValueError):
            e.validate(cfg)

    def test_sources(self):
        class States(dict):
            def async_all(self, domain):
                return [v for k, v in self.items() if k.startswith(domain + ".")]

        states = States()
        states[LIGHT] = NS(state="on", attributes={})
        for i, u in (("p", "kW"), ("e", "Wh")):
            key = "sensor." + i
            states[key] = NS(
                entity_id=key,
                attributes={
                    "unit_of_measurement": u,
                    "state_class": "total_increasing",
                },
                state="2",
            )
        m = NS(
            cfg=e.initial([LIGHT]),
            hass=NS(states=states),
            brightness=lambda k: 50,
            status={},
        )
        reg = NS(async_get=lambda k: NS(device_id="lamp"))
        m.cfg["zones"] = {"garden": dict(name="Garden", members=[]),
                          "pool": dict(name="Pool", members=[LIGHT], parent="garden")}
        m.cfg["groups"] = {"path": dict(name="Path", members=[LIGHT], zones=["garden", "pool"])}
        found = collect(m, reg)[LIGHT]
        self.assertEqual(found["scopes"].count("groups/path"), 1)
        self.assertIn("zones/garden", found["scopes"])
        self.assertEqual(found["w"], 2000)
        self.assertEqual(found["kwh"], 0.002)
        states["sensor.extra"] = NS(
            entity_id="sensor.extra",
            state="nan",
            attributes={"unit_of_measurement": "W"},
        )
        self.assertIsNone(collect(m, reg)[LIGHT]["power"])
        self.assertIsNone(reading(states["sensor.extra"], ["W"]))
        m.cfg["lights"][LIGHT]["meter"] = {"power": "sensor.p", "energy": "none"}
        self.assertEqual(collect(m, reg)[LIGHT]["power"], "sensor.p")
        self.assertIsNone(collect(m, reg)[LIGHT]["energy"])
        e.validate(m.cfg)
        m.cfg["lights"][LIGHT]["meter"]["seconds"] = 0
        with self.assertRaises(ValueError):
            e.validate(m.cfg)

    def test_pause_resume(self):
        self.add()
        self.add()
        total = self.book.data["total"]
        self.book.pause()
        self.assertIsNone(self.book.watts)
        self.assertFalse(self.book.live)
        self.add()
        self.assertEqual(total, self.book.data["total"])
        self.assertTrue(self.book.report(self.now)["current"]["all"]["partial"])

    def test_muting_preserves_incident(self):
        self.add()
        for _ in range(3):
            r = self.add(w=0)
        self.assertTrue(r["alarm"])
        muted = self.add(w=0, settings={"alerts": True, "seconds": 60, "mute": True})
        self.assertEqual(muted["reason"], "low")
        self.assertFalse(muted["alarm"])
        self.assertTrue(self.add(w=0)["alarm"])
        self.assertEqual(len(self.book.data["events"]), 1)
