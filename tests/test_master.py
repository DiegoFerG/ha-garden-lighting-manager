"""Master mode and health tests with simulated Home Assistant entities."""

import asyncio
from copy import deepcopy
from datetime import timedelta
from types import SimpleNamespace as NS
from unittest import IsolatedAsyncioTestCase
from unittest.mock import patch

import test_runtime
from test_engine import LIGHT


class MasterTests(IsolatedAsyncioTestCase):
    asyncSetUp = test_runtime.ManagerTests.asyncSetUp

    async def authorize(self, **kwargs):
        cfg = deepcopy(self.m.cfg)
        cfg["lights"][LIGHT].update(live=True, **kwargs)
        await self.m.run("save", self.m.data["revision"], cfg)

    async def test_standalone(self):
        self.assertEqual(self.m.mode, "observe")
        self.assertFalse(self.m.ready)
        with self.assertRaises(ValueError):
            await self.m.run("mode", "control")
        await self.authorize()
        self.assertTrue(self.m.ready)
        self.call.assert_not_called()
        await self.m.run("mode", "control")
        self.assertEqual(self.call.await_args.args[:2], ("light", "turn_on"))
        await self.m.run("mode", "inhibited")
        await self.m.run("session", "arrival", True)
        self.assertEqual(self.m.status[LIGHT]["level"], 75)
        self.assertEqual(self.m.status[LIGHT]["gate"], "inhibited")
        self.assertFalse(self.m.ready)
        with self.assertRaises(ValueError):
            await self.m.run("mode", "control")
        self.assertEqual(self.call.await_count, 1)
        self.assertTrue(self.m.cfg["lights"][LIGHT]["live"])
        await self.m.run("mode", "observe")
        self.assertEqual(self.m.status[LIGHT]["gate"], "observe")
        self.assertEqual(self.call.await_count, 1)

    async def test_control_blockers_explain_multiple_causes(self):
        self.assertIn("no_authorized_lights", {b["reason"] for b in self.m.control_blockers()})
        self.hass.states["sensor.authority"] = NS(state="LOGO")
        await self.authorize(guard="sensor.authority", required="HA")
        self.hass.states[LIGHT].state = "unavailable"
        await self.m.run("session", "arrival", True)
        blockers = {b["reason"]: b["lights"] for b in self.m.diagnostics()["control_blockers"]}
        self.assertEqual(blockers["blocked"], [LIGHT])
        self.assertEqual(blockers["unavailable"], [LIGHT])
        self.assertIn("active_sessions", blockers)
        self.assertFalse(self.m.ready)
        with self.assertRaises(ValueError):
            await self.m.run("mode", "control")
        self.call.assert_not_called()
        await self.m.run("session", "arrival", False)
        self.hass.states["sensor.authority"].state = "HA"
        self.hass.states[LIGHT].state = "off"
        await self.m.run()
        self.assertTrue(self.m.ready)
        self.assertEqual(self.m.diagnostics()["control_blockers"], [])
        self.call.assert_not_called()

    async def test_stale_preview_and_control(self):
        await self.authorize()
        await self.m.run("manual", LIGHT, 100)
        with self.assertRaises(ValueError):
            await self.m.run("mode", "control", 0)
        self.call.assert_not_called()
        await self.m.run("mode", "control", self.m.data["revision"])
        self.assertEqual(self.call.await_args.args[2]["brightness_pct"], 50)
        await self.m.run("mode", "inhibited")
        saved = deepcopy(self.m.store.async_save.await_args.args[0])
        self.m.store.async_load.return_value = saved
        await self.m.load()
        await self.m.run()
        self.assertEqual(self.m.mode, "inhibited")
        self.assertEqual(self.call.await_count, 1)

    async def test_legacy_and_invalid(self):
        data = deepcopy(self.m.data)
        del data["mode"]
        data["cfg"]["lights"][LIGHT]["live"] = True
        self.m.store.async_load.return_value = data
        await self.m.load()
        self.assertEqual(self.m.mode, "control")
        data["mode"] = "bad"
        await self.m.load()
        self.assertEqual(self.m.mode, "inhibited")
        await self.m.run()
        self.call.assert_not_called()

    async def test_unavailable_or_non_dimmable(self):
        await self.authorize()
        lamp = self.hass.states[LIGHT]
        for state, reason in [("unavailable", "unavailable"), ("off", "not_dimmable")]:
            lamp.state = state
            lamp.attributes["supported_color_modes"] = ["onoff"]
            await self.m.run()
            self.assertFalse(self.m.ready)
            self.assertIn(reason, self.m.status[LIGHT]["checks"]["reasons"])
            with self.assertRaises(ValueError):
                await self.m.run("mode", "control")
        self.call.assert_not_called()

    async def test_bridge_paused(self):
        self.hass.states["sensor.local"] = NS(state="0:0:0")
        await self.authorize(contact="sensor.local", bridge="glm_test")
        self.call.return_value = {"status": 200}
        await self.m.run("mode", "control")
        self.assertEqual(self.call.await_count, 1)
        await self.m.run("mode", "inhibited")
        await self.m.run("manual", LIGHT, 100)
        await self.m.run()
        self.assertEqual(self.call.await_count, 1)

    async def test_watchdog(self):
        self.assertTrue(self.m.healthy)
        self.assertIsNotNone(self.m.duration)
        old = self.m.last_cycle
        with patch("glm.runtime.build", side_effect=RuntimeError):
            with self.assertRaises(RuntimeError):
                await self.m.run()
        self.assertEqual(self.m.last_cycle, old)
        self.assertFalse(self.m.healthy)
        await self.m.watchdog(None)
        self.assertTrue(self.m.healthy)
        self.m.last_success -= 91
        self.assertFalse(self.m.healthy)
        async with self.m.lock:
            await self.m.watchdog(None)
            self.assertFalse(self.m.healthy)
        await self.m.watchdog(None)
        self.assertTrue(self.m.healthy)
        self.assertEqual(self.m.errors, 0)

    async def test_pause_between_two_lights(self):
        cfg = deepcopy(self.m.cfg)
        cfg["lights"][LIGHT]["live"] = True
        cfg["lights"]["light.two"] = deepcopy(cfg["lights"][LIGHT])
        self.hass.states["light.two"] = deepcopy(self.hass.states[LIGHT])
        await self.m.run("save", 0, cfg)
        entered = asyncio.Event()
        release = asyncio.Event()

        async def service(*args, **kwargs):
            entered.set()
            await release.wait()

        self.call.side_effect = service
        task = asyncio.create_task(self.m.run("mode", "control"))
        await asyncio.wait_for(entered.wait(), 2)
        stop = asyncio.create_task(self.m.run("mode", "inhibited"))
        await asyncio.sleep(0)
        release.set()
        await asyncio.gather(task, stop)
        self.assertEqual(self.m.mode, "inhibited")
        self.assertEqual(self.call.await_count, 1)

    async def test_device_error_does_not_stop_engine(self):
        await self.authorize()
        self.call.side_effect = TimeoutError()
        with self.assertLogs("glm.runtime", level="ERROR"):
            await self.m.run("mode", "control")
        self.assertTrue(self.m.healthy)
        self.assertEqual(self.m.errors, 1)
        self.assertFalse(self.m.ready)
        self.hass.states[LIGHT].state = "on"
        self.hass.states[LIGHT].attributes["brightness"] = 128
        await self.m.run()
        self.assertEqual(self.m.errors, 0)

    async def test_platforms(self):
        import sys
        import types
        from importlib import import_module

        class Entity:
            async def async_added_to_hass(self):
                pass

            def async_on_remove(self, remove):
                self.remove = remove

            def async_write_ha_state(self):
                self.updated = True

        self.m.entry.title = "Demo"
        modules = {
            n: types.ModuleType(n)
            for n in [
                "homeassistant",
                "homeassistant.components",
                "homeassistant.core",
                "homeassistant.exceptions",
                "homeassistant.components.sensor",
                "homeassistant.components.binary_sensor",
                "homeassistant.components.select",
            ]
        }
        modules["glm.runtime"] = self.runtime_module
        modules["homeassistant.core"].callback = lambda fn: fn
        modules["homeassistant.exceptions"].HomeAssistantError = RuntimeError
        modules["homeassistant.components.sensor"].SensorEntity = Entity
        modules["homeassistant.components.sensor"].SensorDeviceClass = NS(
            TIMESTAMP="timestamp"
        )
        modules["homeassistant.components.binary_sensor"].BinarySensorEntity = Entity
        modules["homeassistant.components.select"].SelectEntity = Entity
        entities = []
        with patch.dict(sys.modules, modules):
            for platform in ["sensor", "binary_sensor", "select"]:
                await import_module("glm." + platform).async_setup_entry(
                    self.hass, self.m.entry, entities.extend
                )
        self.assertEqual(len({x._attr_unique_id for x in entities}), 9)
        for ent in entities:
            await ent.async_added_to_hass()
        _, overview, catalog, stamp, duration, errors, healthy, ready, mode = entities
        self.assertEqual(overview.extra_state_attributes["schema_version"], 1)
        self.assertEqual(catalog.native_value, len(catalog.extra_state_attributes["scenes"]))
        self.assertTrue(healthy.is_on)
        self.assertFalse(ready.is_on)
        self.assertEqual(errors.native_value, 0)
        self.assertEqual(stamp.native_value, self.now)
        self.assertGreaterEqual(duration.native_value, 0)
        with self.assertRaises(RuntimeError):
            await mode.async_select_option("control")
        await self.authorize()
        await mode.async_select_option("inhibited")
        self.assertEqual(mode.current_option, "inhibited")
        self.assertTrue(ready.is_on)
        self.assertTrue(all(x.updated for x in entities))
        self.call.assert_not_called()
        for ent in entities:
            ent.remove()
        self.assertFalse(self.m.listeners)

    async def test_individual_review_while_controlling(self):
        await self.authorize()
        await self.m.run("mode", "control")
        await self.m.run("session", "arrival", True)
        before = deepcopy(self.m.data)
        cfg = deepcopy(self.m.cfg)
        printer = "light.printer"
        self.hass.states[printer] = NS(state="off", attributes={"supported_color_modes": ["onoff"]})
        cfg["lights"][printer] = dict(cfg["lights"][LIGHT], live=True, enabled=False,
                                      profile="", exclude_global=True)
        cfg["effects"]["printer"] = dict(cfg["effects"]["arrival"], all=False,
                                          targets={printer: 100}, name="Printer")
        rev = before["revision"]
        self.call.reset_mock()
        cfg["lights"][printer]["guard"] = "sensor.permission"
        self.hass.states["sensor.permission"] = NS(state="off")
        with self.assertRaisesRegex(ValueError, "blocked"):
            await self.m.run("review", rev, cfg)
        self.hass.states["sensor.permission"].state = cfg["lights"][printer]["required"]
        managers = self.hass.data[self.runtime_module.DOMAIN]
        managers["other"] = NS(cfg={"lights": {printer: {"live": True}}})
        with self.assertRaisesRegex(ValueError, "duplicate live light"):
            await self.m.run("review", rev, cfg)
        del managers["other"]
        plan = await self.m.run("review", rev, cfg)
        self.assertFalse(plan[printer]["send"])
        self.assertEqual(plan[printer]["actions"], ["printer"])
        self.assertEqual(self.m.data, before)
        with self.assertRaisesRegex(ValueError, "review_permissions"):
            await self.m.run("save", rev, cfg)
        self.hass.states[printer].state = "on"
        with self.assertRaisesRegex(ValueError, "review_permissions"):
            await self.m.run("save", rev, cfg, grants=plan)
        self.assertEqual(self.m.data, before)
        self.hass.states[printer].state = "off"
        await self.m.run("save", rev, cfg, grants=plan)
        self.assertEqual(self.m.mode, "control")
        self.call.assert_not_called()
        await self.m.run("session", "printer", True)
        self.assertEqual(self.call.await_args.args[2]["entity_id"], printer)
        self.assertNotIn("brightness_pct", self.call.await_args.args[2])

    async def test_inhibit_slow_services(self):
        cfg = deepcopy(self.m.cfg)
        cfg["lights"][LIGHT]["live"] = True
        for i in range(4):
            k = f"light.slow_{i}"
            cfg["lights"][k] = deepcopy(cfg["lights"][LIGHT])
            self.hass.states[k] = deepcopy(self.hass.states[LIGHT])
        await self.m.run("save", self.m.data["revision"], cfg)
        release = asyncio.Event()

        async def stall(*args, **kwargs):
            await release.wait()

        self.call.side_effect = stall
        clock = asyncio.get_running_loop().time
        start = clock()
        await asyncio.wait_for(self.m.run("mode", "control"), 2)
        cycle = clock() - start
        tasks = list(self.m.inflight.values())
        self.assertEqual(len(tasks), 3)
        await self.m.run()
        self.assertEqual(self.call.await_count, 3)
        start = clock()
        await asyncio.wait_for(self.m.run("mode", "inhibited"), 1)
        print(f"Slow services cycle {cycle:.3f}s, inhibit {clock()-start:.3f}s")
        release.set()
        await asyncio.gather(*tasks)
        await self.m.run()
        self.assertEqual(self.call.await_count, 3)
        self.call.side_effect = None
        await self.m.run("mode", "observe")
        await self.m.run("mode", "control")
        self.assertEqual(self.call.await_count, 8)

    async def test_confirmation_after_slow_reply(self):
        await self.authorize()
        release = asyncio.Event()

        async def service(*args, **kwargs):
            await release.wait()

        self.call.side_effect = service
        await self.m.run("mode", "control")
        task = self.m.inflight[LIGHT]
        self.now += timedelta(seconds=9)
        release.set()
        await task
        await self.m.run()
        self.assertEqual(self.call.await_count, 1)
        self.assertGreaterEqual(self.m.delivery[LIGHT]["next"], self.now.timestamp()+5)
        self.hass.states[LIGHT].state = "on"
        self.hass.states[LIGHT].attributes["brightness"] = 128
        self.now += timedelta(seconds=6)
        await self.m.run()
        self.assertEqual(self.call.await_count, 1)
        self.assertEqual(self.m.delivery[LIGHT]["phase"], "confirmed")
