from copy import deepcopy
from datetime import timedelta
from types import SimpleNamespace as NS
from unittest import IsolatedAsyncioTestCase

import test_runtime
from test_engine import LIGHT
from test_engine import e as engine


class Actions(IsolatedAsyncioTestCase):
    asyncSetUp = test_runtime.ManagerTests.asyncSetUp

    async def test_clock_and_last_activation(self):
        cfg = deepcopy(self.m.cfg)
        path = "binary_sensor.path"
        self.hass.states[path] = NS(state="off", last_changed=self.now)
        cfg["effects"]["arrival"].update(
            trigger=path,
            match="off",
            release=False,
            kind="event",
            conditions={
                "op": "and",
                "items": [
                    {"op": "clock", "from": "20:00", "to": "05:00"},
                    {"op": "last_on", "entity": path, "seconds": 30},
                ],
            },
        )
        await self.m.run("save", 0, cfg)
        self.assertFalse(self.m.data["state"]["sessions"])
        self.hass.states[path].state = "on"
        await self.m.run()
        self.hass.states[path].state = "off"
        self.now += timedelta(seconds=29)
        await self.m.run()
        self.assertFalse(self.m.data["state"]["sessions"])
        self.now += timedelta(seconds=1)
        await self.m.run()
        self.assertTrue(self.m.data["state"]["sessions"])
        self.now += timedelta(hours=8)
        await self.m.run()
        self.assertFalse(self.m.data["state"]["sessions"])

    async def test_basement(self):
        cfg = deepcopy(self.m.cfg)
        self.hass.states["binary_sensor.path"] = NS(state="off", last_changed=self.now)
        self.hass.states["sun.sun"] = NS(
            state="below_horizon", attributes={"elevation": -4}
        )
        cfg["effects"]["arrival"].update(
            kind="arrival",
            trigger="binary_sensor.door",
            match="on",
            release=False,
            restart=True,
            duration=3,
            conditions=dict(
                op="and",
                items=[
                    dict(entity="binary_sensor.path", op="eq", value="off", seconds=30),
                    dict(entity="sun.sun", attribute="elevation", op="lt", value="-3"),
                ],
            ),
        )
        await self.m.run("save", 0, cfg)
        self.assertEqual(self.m.cfg["effects"]["arrival"]["kind"], "temporary")

        async def change(a, b):
            await self.m.run(
                "trigger",
                "binary_sensor.door",
                dict(old_state=NS(state=a), new_state=NS(state=b)),
            )

        before = deepcopy(self.m.data)
        self.assertEqual(
            self.m.preview(cfg["effects"]["arrival"]["conditions"]),
            [False, False, True],
        )
        self.assertEqual(self.m.data, before)
        await change("off", "on")
        self.assertEqual(self.m.reports["arrival"]["reason"], "conditions")
        self.assertEqual(self.m.reports["arrival"]["trace"], [False, False, True])
        self.assertFalse(self.m.data["state"]["sessions"])
        await change("on", "off")
        self.now += timedelta(seconds=30)
        self.assertEqual(
            self.m.preview(cfg["effects"]["arrival"]["conditions"]), [True, True, True]
        )
        self.assertEqual(self.m.reports["arrival"]["trace"], [False, False, True])
        await change("off", "on")
        await change("on", "off")
        self.assertEqual(
            self.m.status[LIGHT]["arrival_end"], self.now.timestamp() + 180
        )
        self.assertEqual(self.m.reports["arrival"]["reason"], "started")
        self.now += timedelta(seconds=10)
        await change("off", "on")
        self.assertEqual(
            self.m.status[LIGHT]["arrival_end"], self.now.timestamp() + 180
        )
        self.now += timedelta(seconds=180)
        await self.m.run()
        self.assertFalse(self.m.data["state"]["sessions"])
        self.call.assert_not_called()

    async def test_event(self):
        cfg = deepcopy(self.m.cfg)
        sensor = NS(state="on")
        self.hass.states["binary_sensor.door"] = sensor
        cfg["effects"]["arrival"].update(
            kind="event",
            trigger="binary_sensor.door",
            match="on",
            release=False,
            delay_on=5,
            delay_off=30,
        )
        await self.m.run("save", 0, cfg)
        self.assertFalse(self.m.data["state"]["sessions"])
        self.now += timedelta(seconds=5)
        await self.m.run()
        self.assertEqual(self.m.status[LIGHT]["level"], 75)
        sensor.state = "off"
        await self.m.run()
        self.assertEqual(self.m.status[LIGHT]["end"], self.now.timestamp() + 30)
        sensor.state = "on"
        await self.m.run()
        self.assertEqual(self.m.status[LIGHT]["end"], 0)
        await self.m.run("session", "arrival", False)
        await self.m.run()
        self.assertFalse(self.m.data["state"]["sessions"])
        self.assertEqual(self.m.reports["arrival"]["reason"], "cancel")
        sensor.state = "off"
        await self.m.run()
        sensor.state = "on"
        await self.m.run()
        self.now += timedelta(seconds=5)
        await self.m.run()
        sensor.state = "off"
        await self.m.run()
        self.now += timedelta(seconds=30)
        await self.m.run()
        self.assertFalse(self.m.data["state"]["sessions"])
        self.call.assert_not_called()

    def test_unknown(self):
        node = dict(
            op="not",
            items=[
                dict(
                    op="or",
                    items=[dict(entity="binary_sensor.missing", op="eq", value="on")],
                )
            ],
        )
        engine.validate_filter(node)
        self.assertIsNone(engine.matches(node, {}.get, 0, []))
        cfg = engine.initial([LIGHT])
        cfg["effects"]["arrival"].update(kind="special", duration=0, priority=55)
        engine.validate(cfg)
        self.assertEqual(cfg["effects"]["arrival"]["kind"], "ambient")
        self.assertEqual(cfg["effects"]["arrival"]["priority"], 55)
