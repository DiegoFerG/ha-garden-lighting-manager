"""Exercise the real manager against a deterministic, isolated HA adapter."""

import sys
import types
from copy import deepcopy
from datetime import datetime
from types import SimpleNamespace as NS
from unittest import IsolatedAsyncioTestCase
from unittest.mock import AsyncMock, patch

from test_engine import DAY, LIGHT


class ManagerTests(IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        modules = {
            key: types.ModuleType(key)
            for key in [
                "homeassistant",
                "homeassistant.core",
                "homeassistant.helpers",
                "homeassistant.helpers.event",
                "homeassistant.helpers.storage",
                "homeassistant.util",
            ]
        }
        modules["homeassistant.core"].callback = lambda fn: fn
        modules["homeassistant.helpers.storage"].Store = lambda *args: AsyncMock()
        event = modules["homeassistant.helpers.event"]
        event.async_track_state_change_event = lambda *a: lambda: None
        event.async_track_point_in_utc_time = lambda *a: lambda: None
        self.now = DAY.replace(hour=21)
        modules["homeassistant.util"].dt = NS(
            now=lambda: self.now, utc_from_timestamp=datetime.fromtimestamp
        )
        with patch.dict(sys.modules, modules):
            from glm.runtime import DOMAIN, Manager

            self.runtime_module = sys.modules["glm.runtime"]
        self.hass = NS(
            data={DOMAIN: {}},
            config=NS(latitude=40, longitude=-3, elevation=0),
            states={LIGHT: NS(state="off", attributes={"supported_features": 32})},
            is_running=True,
            services=NS(async_call=AsyncMock(), has_service=lambda *args: True),
        )
        self.m = Manager(self.hass, NS(entry_id="test", data={"lights": [LIGHT]}))
        self.hass.data[DOMAIN]["test"] = self.m
        self.call = self.hass.services.async_call
        self.m.store.async_load.return_value = None
        await self.m.load()
        await self.m.run()

    async def test_observe_then_control(self):
        await self.m.run("session", "arrival", True)
        self.call.assert_not_called()
        self.assertEqual(self.m.status[LIGHT]["level"], 75)
        cfg = deepcopy(self.m.cfg)
        cfg["lights"][LIGHT].update(live=True, guard="sensor.gate", required="HA")
        with self.assertRaises(ValueError):
            await self.m.run("save", 0, cfg)
        await self.m.run("session", "arrival", False)
        await self.m.run("save", 0, cfg)
        self.call.assert_not_called()
        with self.assertRaisesRegex(ValueError, "blocked"):
            await self.m.run("mode", "control")
        self.hass.states["sensor.gate"] = NS(state="HA")
        await self.m.run("mode", "control")
        self.call.assert_awaited_once()
        self.assertEqual(self.call.await_args.args[2]["brightness_pct"], 50)
        self.hass.states["sensor.gate"].state = "PLC"
        await self.m.run("session", "arrival", True)
        self.assertEqual(self.call.await_count, 1)
        self.hass.states["sensor.gate"].state = "HA"
        await self.m.run()
        self.assertEqual(self.call.await_args.args[2]["brightness_pct"], 75)
        self.assertEqual(self.call.await_count, 2)

    async def test_local_reconciliation(self):
        cfg = deepcopy(self.m.cfg)
        cfg["lights"][LIGHT].update(live=True, contact="sensor.action")
        await self.m.run("save", 0, cfg)
        self.call.assert_not_called()
        self.hass.states["sensor.action"] = NS(state=f"1:{int(self.now.timestamp())}:0")
        await self.m.run()
        await self.m.run("mode", "control")
        self.assertEqual(self.m.status[LIGHT]["level"], 0)
        self.call.assert_not_called()
        await self.m.run("session", "arrival", True)
        self.hass.states["sensor.action"].state = "0:0:0"
        await self.m.run()
        self.assertEqual(self.m.status[LIGHT]["gate"], "local_sync")

    async def test_store_restart(self):
        await self.m.run("session", "arrival", True)
        restored = deepcopy(self.m.store.async_save.await_args.args[0])
        self.m.store.async_load.return_value = restored
        self.now = DAY.replace(hour=21, minute=16)
        await self.m.load()
        await self.m.run()
        self.assertEqual(self.m.status[LIGHT]["level"], 50)
        self.assertEqual(self.m.data["state"]["sessions"], {})
        self.call.assert_not_called()

    async def test_revision_and_validation(self):
        with self.assertRaises(ValueError):
            await self.m.run("save", 99, self.m.cfg)
        invalid = deepcopy(self.m.cfg)
        invalid["effects"]["arrival"]["priority"] = 100
        with self.assertRaises(ValueError):
            await self.m.run("save", 0, invalid)
        self.assertEqual(self.m.data["revision"], 0)

    async def test_trigger_and_bridge(self):
        cfg = deepcopy(self.m.cfg)
        cfg["effects"]["arrival"].update(
            trigger="binary_sensor.gate", match="on", release=True
        )
        cfg["lights"][LIGHT].update(
            live=True, contact="sensor.action", bridge="glm_test"
        )
        self.hass.states["sensor.action"] = NS(state="0:0:0")
        self.call.return_value = {"status": 200}
        await self.m.run("save", 0, cfg)
        self.call.assert_not_called()
        await self.m.run("mode", "control")
        self.assertEqual(self.call.await_args.args[:2], ("rest_command", "glm_test"))
        await self.m.run(
            "trigger",
            "binary_sensor.gate",
            dict(old_state=NS(state="off"), new_state=NS(state="on")),
        )
        expected = self.now.timestamp() + 900
        self.assertEqual(self.call.await_args.args[2]["command"]["end"], expected)
        await self.m.run(
            "trigger",
            "binary_sensor.gate",
            dict(old_state=NS(state="on"), new_state=NS(state="off")),
        )
        self.assertEqual(self.call.await_args.args[2]["command"]["end"], 0)
        self.assertEqual(self.call.await_count, 3)
        self.hass.states["sensor.action"].state = "unavailable"
        await self.m.run("session", "arrival", True)
        self.assertEqual(self.call.await_count, 3)
        self.assertEqual(self.m.status[LIGHT]["gate"], "local_sync")

    async def test_duplicate_owner(self):
        cfg = deepcopy(self.m.cfg)
        cfg["lights"][LIGHT]["live"] = True
        self.hass.data["garden_lighting_manager"]["second"] = NS(cfg=cfg)
        with self.assertRaises(ValueError):
            await self.m.run("save", 0, cfg)
        self.call.assert_not_called()

    async def test_suspend_manual_and_return(self):
        await self.m.run("manual", LIGHT, 100)
        cfg = deepcopy(self.m.cfg)
        cfg["lights"][LIGHT]["enabled"] = False
        await self.m.run("save", 0, cfg)
        self.assertEqual(self.m.status[LIGHT]["level"], 100)
        await self.m.run("session", "arrival", True)
        self.assertEqual(self.m.status[LIGHT]["level"], 75)
        await self.m.run("session", "arrival", False)
        self.assertEqual(self.m.status[LIGHT]["level"], 100)
        cfg = deepcopy(self.m.cfg)
        cfg["lights"][LIGHT]["enabled"] = True
        await self.m.run("save", 1, cfg)
        self.assertEqual(self.m.status[LIGHT]["level"], 50)
        self.call.assert_not_called()

    async def test_dashboard_metadata(self):
        modules = {
            "homeassistant.core": NS(callback=lambda fn: fn),
            "homeassistant.components.sensor": NS(
                SensorDeviceClass=NS(TIMESTAMP="timestamp"), SensorEntity=object
            ),
            "glm.runtime": self.runtime_module,
        }
        with patch.dict(sys.modules, modules):
            from glm.sensor import LightsOn

        self.m.entry.title = "Jardín"
        self.m.cfg["zones"] = {"pool": {"name": "Piscina", "members": [LIGHT]}}
        await self.m.run("session", "arrival", True)
        sensor = LightsOn(self.m)
        attrs = sensor.extra_state_attributes
        self.assertEqual(attrs["collections"]["zones"]["pool"], [LIGHT])
        self.assertEqual(attrs["active_actions"]["arrival"]["members"], [LIGHT])
        self.assertEqual(
            attrs["light_details"][LIGHT]["manual"],
            self.m.cfg["lights"][LIGHT]["manual"],
        )
        self.assertTrue(attrs["healthy"])
        await self.m.run("session", "arrival", False)
        self.assertFalse(sensor.extra_state_attributes["active_actions"])
        self.call.assert_not_called()
