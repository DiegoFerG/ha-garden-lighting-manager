"""End-to-end manager cycles with a simulated HA clock and light."""

from copy import deepcopy
from datetime import timedelta
from types import SimpleNamespace as NS
from unittest import IsolatedAsyncioTestCase

import test_runtime
from test_engine import LIGHT, e


class DeliveryTests(IsolatedAsyncioTestCase):
    asyncSetUp = test_runtime.ManagerTests.asyncSetUp

    async def start(self, retries=3, delay=5, alerts=True, **light):
        cfg = deepcopy(self.m.cfg)
        cfg["delivery"] = dict(retries=retries, delay=delay, alerts=alerts)
        cfg["lights"][LIGHT].update(live=True, **light)
        await self.m.run("save", 0, cfg)
        await self.m.run("mode", "control")

    async def advance(self, seconds):
        self.now += timedelta(seconds=seconds)
        await self.m.run()

    @property
    def report(self):
        return self.m.status[LIGHT]["delivery"]

    def confirm(self):
        lamp = self.hass.states[LIGHT]
        lamp.state = "on"
        lamp.attributes["brightness"] = 128

    async def test_backoff_exhaustion_and_late_confirmation(self):
        await self.start(transition=3)
        self.assertEqual(self.report["phase"], "transition")
        await self.advance(3)
        self.assertEqual(self.report["phase"], "pending")
        for count, interval in enumerate([5, 13, 23], 2):
            await self.advance(interval - 1)
            self.assertEqual(self.call.await_count, count - 1)
            await self.advance(1)
            self.assertEqual(self.report["phase"], "retrying")
            self.assertEqual(self.report["attempts"], count)
        await self.advance(43)
        await self.advance(90)
        self.assertEqual(self.report["phase"], "failed")
        self.assertEqual(self.call.await_count, 4)
        self.assertTrue(self.m.incidents())
        self.confirm()
        await self.advance(1)
        self.assertEqual(self.report["phase"], "confirmed")
        self.assertEqual(self.report["confirmed"], self.now.timestamp())
        self.assertFalse(self.m.incidents())
        self.assertFalse(self.m.errors)

    async def test_explicit_retry(self):
        await self.start(retries=0, alerts=False)
        await self.advance(20)
        self.assertEqual(self.report["phase"], "failed")
        self.assertFalse(self.m.incidents())
        await self.m.run("retry", LIGHT)
        self.assertEqual(self.call.await_count, 2)
        with self.assertRaises(ValueError):
            await self.m.run("retry", LIGHT)
        await self.m.run("mode", "inhibited")
        await self.advance(120)
        self.assertEqual(self.call.await_count, 2)

    async def test_change_during_fade(self):
        await self.start()
        await self.m.run("manual", LIGHT, 0)
        self.assertEqual(self.call.await_args.args[1], "turn_off")
        await self.advance(1)
        self.assertEqual(self.report["phase"], "confirmed")
        await self.advance(120)
        self.assertEqual(self.call.await_count, 2)

    async def test_recover_new_target(self):
        self.hass.states["sensor.guard"] = NS(state="HA")
        await self.start(guard="sensor.guard", required="HA")
        self.hass.states["sensor.guard"].state = "PLC"
        await self.advance(30)
        self.assertEqual(self.report["phase"], "blocked")
        self.assertFalse(self.m.incidents())
        await self.m.run("manual", LIGHT, 30)
        self.hass.states["sensor.guard"].state = "HA"
        self.hass.states[LIGHT].state = "unavailable"
        await self.advance(20)
        self.assertTrue(self.m.incidents())
        self.assertEqual(self.call.await_count, 1)
        self.hass.states[LIGHT].state = "off"
        await self.advance(1)
        self.assertEqual(self.call.await_args.args[2]["brightness_pct"], 30)
        self.assertEqual(self.report["attempts"], 1)
        self.assertFalse(self.m.incidents())

    async def test_reboot_recomputes(self):
        await self.start()
        saved = deepcopy(self.m.data)
        self.m.stop()
        m = type(self.m)(self.hass, self.m.entry)
        self.hass.data[self.runtime_module.DOMAIN]["test"] = m
        m.store.async_load.return_value = saved
        self.confirm()
        await m.load()
        await m.run()
        self.assertEqual(m.mode, "control")
        self.assertEqual(m.status[LIGHT]["phase"], "confirmed")
        self.assertEqual(self.call.await_count, 1)

    async def test_dashboard(self):
        cfg = deepcopy(self.m.cfg)
        cfg["lights"]["light.second"] = deepcopy(cfg["lights"][LIGHT])
        cfg["zones"] = {"pool": dict(name="Pool", members=list(cfg["lights"]))}
        cfg["groups"] = {"walk": dict(name="Walk", members=[LIGHT])}
        await self.m.run("save", 0, cfg)
        await self.m.run("targets", dict(zone="pool", group="walk"), 65)
        self.assertEqual(self.m.status[LIGHT]["level"], 65)
        self.assertNotEqual(self.m.status["light.second"]["level"], 65)
        await self.m.run("targets", dict(light=LIGHT), None)
        self.assertEqual(self.m.status[LIGHT]["level"], 50)
        for selection in [{}, {"zone": "unknown"}, {"light": LIGHT, "group": "walk"}]:
            with self.assertRaises(ValueError):
                await self.m.run("targets", selection, 50)
        self.call.assert_not_called()

    def test_policy_limits(self):
        cfg = deepcopy(self.m.cfg)
        for bad in [{"delay": 1}, {"retries": 6}, {"alerts": 1}, {"delay": True}, None]:
            cfg["delivery"] = bad
            with self.assertRaises(ValueError):
                e.validate(cfg)

    async def test_rest_accepted_is_not_confirmation(self):
        self.hass.states["sensor.action"] = NS(state="0:0:0")
        self.call.return_value = {"status": 200}
        await self.start(retries=0, contact="sensor.action", bridge="glm_test")
        await self.advance(20)
        self.assertEqual(self.report["phase"], "failed")
        self.confirm()
        await self.advance(1)
        self.assertEqual(self.report["phase"], "confirmed")
        self.assertEqual(self.call.await_count, 1)

    async def test_unknown_dimmer_level_is_not_full_power(self):
        self.hass.states[LIGHT].state = "on"
        self.hass.states[LIGHT].attributes["supported_color_modes"] = ["brightness"]
        self.assertIsNone(self.m.brightness(LIGHT))
        self.hass.states[LIGHT].attributes["supported_color_modes"] = ["onoff"]
        self.assertEqual(self.m.brightness(LIGHT), 100)

    async def test_pause_cancels_pending(self):
        await self.start()
        await self.m.run("mode", "observe")
        await self.advance(80)
        self.assertEqual(self.call.await_count, 1)
        self.assertIsNone(self.report["next"])
        self.assertEqual(self.report["phase"], "observe")
