"""Exercise the real manager against a deterministic, isolated HA adapter."""

import sys
import types
from copy import deepcopy
from datetime import datetime, timedelta
from types import SimpleNamespace as NS
from unittest import IsolatedAsyncioTestCase
from unittest.mock import AsyncMock, Mock, patch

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
        modules["homeassistant.helpers.storage"].Store = lambda *args: AsyncMock(async_delay_save=Mock())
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
        self.hass.data["global_lighting_manager"]["second"] = NS(cfg=cfg)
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

    async def test_outage_deadline_and_recovery(self):
        m = self.m
        cfg = deepcopy(m.cfg)
        cfg["external_states"] = [
            dict(entity="sensor.shared", required="HA", value="PLC", alias="Backup")
        ]
        cfg["delivery"] = {"grace": 3}
        cfg["lights"][LIGHT].update(live=True, guard="sensor.shared", required="HA")
        self.hass.states["sensor.shared"] = NS(state="HA")
        await m.run("save", 0, cfg)
        await m.run("mode", "control")
        self.call.reset_mock()
        self.hass.states["sensor.shared"].state = "No disponible"
        module = self.runtime_module
        with patch.object(module, "async_track_point_in_utc_time") as timer:
            await m.run()
            self.assertEqual(timer.call_args.args[2].timestamp(), self.now.timestamp() + 3)
            self.assertFalse(m.ready)
            self.assertEqual(m.errors, 1)
            self.assertFalse(m.incidents())
            self.now += timedelta(milliseconds=500)
            self.hass.states["sensor.shared"].state = "PLC"
            await m.run()
            self.assertEqual(m.availability.details["authorities"][0]["kind"], "external")
            self.assertFalse(m.incidents())
            self.assertEqual([x["duration"] for x in m.log if "duration" in x], [0.5])
            self.hass.states["sensor.shared"].state = "unavailable"
            await m.run()
            self.now += timedelta(seconds=3)
            await m.tick(None)
            self.assertEqual(len(m.incidents()), 1)
            self.now += timedelta(seconds=1)
            await m.run()
            self.assertEqual(len(m.incidents()), 1)
            self.call.assert_not_called()
            self.hass.states["sensor.shared"].state = "HA"
            await m.run()
            self.assertFalse(m.incidents())
            self.assertFalse(m.availability.started)
            self.hass.states[LIGHT].state = "unavailable"
            await m.run()
            self.assertEqual(m.availability.details["pending"], [LIGHT])
            cancel = timer.return_value
            cancel.reset_mock()
            m.stop()
            cancel.assert_called_once()

    async def test_unavailable_required_state_never_grants_control(self):
        m = self.m
        cfg = deepcopy(m.cfg)
        cfg["lights"][LIGHT].update(live=True, guard="sensor.shared", required="HA")
        self.hass.states["sensor.shared"] = NS(state="HA")
        await m.run("save", 0, cfg)
        await m.run("mode", "control")
        for value in ["No disponible", " UNKNOWN ", "Desconocido", "Unavailable"]:
            m.cfg["lights"][LIGHT]["required"] = value
            self.hass.states["sensor.shared"].state = value
            self.call.reset_mock()
            await m.run("manual", LIGHT, 87)
            self.call.assert_not_called()
            self.assertEqual(m.status[LIGHT]["gate"], "blocked")
            self.assertIn("blocked", m.status[LIGHT]["checks"]["reasons"])
            self.assertEqual(m.availability.details["authorities"][0]["kind"], "unknown")

    async def test_shared_guard_and_independent_control(self):
        m = self.m
        cfg = deepcopy(m.cfg)
        for k in (LIGHT, "light.other", "light.independent"):
            cfg["lights"][k] = dict(cfg["lights"][LIGHT], live=True,
                                    guard="sensor.shared", required="HA")
            self.hass.states[k] = NS(state="off", attributes={})
        cfg["lights"]["light.independent"]["guard"] = "sensor.local"
        self.hass.states["sensor.shared"] = NS(state="HA")
        self.hass.states["sensor.local"] = NS(state="HA")
        await m.run("save", 0, cfg)
        await m.run("mode", "control")
        self.call.reset_mock()
        self.hass.states["sensor.shared"].state = "unknown"
        self.hass.states[LIGHT].state = "unavailable"
        await m.run("session", "arrival", True)
        self.assertEqual(len(m.incidents()), 2)
        self.assertEqual(m.errors, 2)
        self.assertEqual(len(m.availability.details["authorities"]), 1)
        self.assertEqual(m.availability.details["unavailable"], [LIGHT])
        self.assertEqual(m.status["light.independent"]["gate"], "ready")
        self.call.assert_awaited_once()
        self.assertEqual(self.call.await_args.args[2]["entity_id"], "light.independent")

    async def test_sixteen_lights_staggered(self):
        m = self.m
        cfg = deepcopy(m.cfg)
        cfg["delivery"] = {"grace": 2}
        keys = [f"light.garden_{i}" for i in range(16)]
        cfg["lights"] = {
            k: dict(m.cfg["lights"][LIGHT], live=True, guard="sensor.owner", required="HA")
            for k in keys
        }
        self.hass.states["sensor.owner"] = NS(state="HA")
        for key in keys:
            self.hass.states[key] = NS(state="off", attributes={})
        await m.run("save", 0, cfg)
        await m.run("mode", "control")
        self.assertFalse(m.availability.started)
        self.hass.states["sensor.owner"].state = "unknown"
        self.hass.states[keys[0]].state = "unavailable"
        await m.run()
        self.assertEqual(len(m.availability.details["blocked"]), 16)
        self.assertFalse(m.incidents())
        self.now += timedelta(seconds=1)
        self.hass.states[keys[1]].state = "unknown"
        await m.run()
        self.now += timedelta(seconds=1)
        await m.run()
        self.assertEqual(len(m.incidents()), 2)
        self.assertEqual(m.availability.details["pending"], [keys[1]])
        self.now += timedelta(seconds=2)
        self.hass.states["sensor.owner"].state = "HA"
        self.hass.states[keys[0]].state = "off"
        await m.run()
        self.assertEqual(m.incidents(), [keys[1] + " · unavailable"])
        self.hass.states[keys[1]].state = "off"
        await m.run()
        self.assertFalse(m.incidents())

    async def test_coalesced_outage_and_alert_validation(self):
        m = self.m
        m.pending = True
        for state in ("unavailable", "off"):
            m.changed(NS(data={"entity_id": LIGHT, "new_state": NS(state=state)}))
            self.now += timedelta(milliseconds=400)
        await m.run()
        self.assertEqual([x["duration"] for x in m.log if "duration" in x], [0.4])
        self.assertFalse(m.availability.started)
        for invalid in (-1, 301, True, 1.5):
            cfg = deepcopy(m.cfg)
            cfg["delivery"] = {"grace": invalid}
            with self.assertRaisesRegex(ValueError, "grace"):
                await m.run("save", 0, cfg)

    async def test_mixed_installation_aliases_never_grant_permission(self):
        m = self.m
        cfg = deepcopy(m.cfg)
        keys = [LIGHT, "light.shared", "light.local", "light.free"]
        guards = ["sensor.shared", "sensor.shared", "binary_sensor.local", ""]
        for key, guard in zip(keys, guards):
            cfg["lights"][key] = dict(m.cfg["lights"][LIGHT], live=True,
                                      guard=guard, required="on")
            self.hass.states[key] = NS(state="off", attributes={})
        for guard in guards[:3]:
            self.hass.states[guard] = NS(state="on")
        shared = dict(entity=guards[0], required="on", value="Backup", alias="Garden")
        local = dict(entity=guards[2], required="on", value="off", alias="Local")
        for bad in ([shared, shared], [dict(shared, value="on")],
                    [dict(shared, value="unknown")], [dict(local, alias=" ")]):
            cfg["external_states"] = bad
            with self.assertRaisesRegex(ValueError, "external_states"):
                await m.run("save", 0, cfg)
        cfg["external_states"] = [shared, local]
        await m.run("save", 0, cfg)
        await m.run("mode", "control")
        self.call.reset_mock()
        self.hass.states[guards[0]].state = "Backup"
        self.hass.states[guards[2]].state = "off"
        await m.run("session", "arrival", True)
        groups = m.availability.details["authorities"]
        self.assertEqual([(g["alias"], len(g["lights"])) for g in groups],
                         [("Garden", 2), ("Local", 1)])
        self.assertEqual(m.errors, 3)
        self.call.assert_awaited_once()
        self.assertEqual(self.call.await_args.args[2]["entity_id"], keys[3])
        self.call.reset_mock()
        await m.run("manual", LIGHT, 90)
        self.call.assert_not_called()
        for state, expected in [("Other", "blocked"), ("unknown", "unknown")]:
            self.hass.states[guards[0]].state = state
            await m.run()
            group = m.availability.details["authorities"][0]
            self.assertEqual(group["kind"], expected)
            self.assertIsNone(group["alias"])
        self.call.assert_not_called()
        self.hass.states[guards[0]].state = "on"
        await m.run()
        self.assertEqual(m.availability.details["blocked"], [keys[2]])
        self.assertEqual(self.call.await_count, 2)

    async def bind_inputs(self, *rules, **options):
        cfg = deepcopy(self.m.cfg)
        cfg["lights"][LIGHT].update(live=True, **options)
        cfg["inputs"] = [
            dict({"axis": "light", "target": LIGHT, "kind": "service"}, **r)
            for r in rules
        ]
        await self.m.run("save", 0, cfg)

    async def test_bounded_revisions(self):
        m = self.m
        for revision in range(5):
            cfg = deepcopy(m.cfg)
            cfg["journal"] = {"copies": 3}
            cfg["lights"][LIGHT]["manual"] = 20 + revision
            await m.run("save", revision, cfg)
        self.assertEqual(m.data["previous"]["revision"], 4)
        self.assertEqual([x["revision"] for x in m.data["revisions"]], [3, 2])
        self.assertEqual(m.data["revisions"][1]["cfg"]["lights"][LIGHT]["manual"], 21)
        cfg["journal"]["copies"] = 16
        with self.assertRaises(ValueError):
            await m.run("save", 5, cfg)

    async def test_disabled_source_and_binding(self):
        m = self.m
        await self.bind_inputs(*[
            dict(id=g, kind="event", entity="event.key", gesture=g, command="toggle",
                 enabled=g != "double", source_enabled=g != "single")
            for g in ("single", "double", "long")
        ])
        async def press(g):
            await m.run("trigger", "event.key", dict(
                old_state=NS(state="a"), new_state=NS(state="b", attributes={"event_type": g})))
        await press("long")
        self.assertNotIn("long", m.input_reports)
        cfg = deepcopy(m.cfg)
        cfg["inputs"][0]["source_enabled"] = True
        await m.run("save", 1, cfg)
        await press("double")
        self.assertNotIn("double", m.input_reports)
        await press("long")
        self.assertIn("long", m.input_reports)

    async def test_gestures_independent(self):
        m = self.m
        await self.bind_inputs(*[
            dict(id=g, kind="event", entity="event.key", gesture=g,
                 command=c, effect="arrival")
            for g, c in zip(["single", "double", "triple", "long"],
                            ["toggle", "auto", "toggle_action", "force"])
        ])
        async def press(g, old="a"):
            await m.run("trigger", "event.key", dict(
                old_state=NS(state=old), new_state=NS(state="b", attributes={"event_type": g})))
        await press("single")
        self.assertEqual(m.input_reports["single"]["result"], "inactive")
        await m.run("mode", "control")
        for old in ("unknown", "unavailable", "b"):
            await press("triple", old)
        self.assertEqual(m.status[LIGHT]["level"], 50)
        await press("triple")
        self.assertEqual(m.status[LIGHT]["level"], 75)
        await press("triple")
        self.assertEqual(m.status[LIGHT]["level"], 50)
        for g, target in [("single", 100), ("single", 0), ("double", 50)]:
            await press(g)
            self.assertEqual(m.status[LIGHT]["level"], target)

    async def test_force_lux_gate_and_manual_off(self):
        m = self.m
        self.hass.states[LIGHT].attributes["supported_color_modes"] = ["onoff"]
        self.hass.states["sensor.guard"] = NS(state="on")
        self.hass.states["sensor.lux"] = NS(state="200")
        await self.bind_inputs(*[dict(id=c, command=c, meter="sensor.lux", lux=40)
                                 for c in ("toggle", "force")], guard="sensor.guard", enabled=False)
        await m.run("mode", "control")
        await m.run("input", "toggle")
        self.assertEqual(m.input_reports["toggle"]["result"], "skipped")
        await m.run("input", "force")
        await m.run("session", "arrival", True)
        self.assertEqual(m.status[LIGHT]["level"], 100)
        self.hass.states["sensor.guard"].state = "off"
        self.call.reset_mock()
        await m.run("input", "force")
        self.call.assert_not_called()
        self.hass.states["sensor.guard"].state = "on"
        await m.run()
        self.assertTrue(m.status[LIGHT]["intervention"]["forced"])
        await m.run("manual", LIGHT, 0)
        self.assertEqual(m.status[LIGHT]["level"], 0)

    async def test_maintained_and_deadline(self):
        m = self.m
        switch = self.hass.states["binary_sensor.key"] = NS(state="off")
        await self.bind_inputs(dict(id="key", command="off", kind="while_on",
                                   entity="binary_sensor.key"),
                               dict(id="test", command="scene", scene="night",
                                    policy="timer", seconds=10))
        await m.run("mode", "control")
        for pos, target in [("on", 0), ("unknown", 50), ("on", 0), ("off", 50)]:
            switch.state = pos
            await m.run()
            self.assertEqual(m.status[LIGHT]["level"], target)
        await m.run("input", "test")
        self.assertEqual(m.status[LIGHT]["level"], 15)
        self.now += timedelta(seconds=11)
        await m.run()
        self.assertEqual(m.status[LIGHT]["level"], 50)

    async def test_reject_duplicate_edge(self):
        with self.assertRaisesRegex(ValueError, "input_duplicate"):
            await self.bind_inputs(*[dict(id=k, command="toggle", kind=k,
                                          entity="switch.key") for k in ("change", "fall")])

    async def test_input_restart_preserves_deadline(self):
        await self.bind_inputs(dict(id="timer", command="on", policy="timer", seconds=120))
        await self.m.run("mode", "control")
        await self.m.run("input", "timer")
        recovered = self.runtime_module.Manager(self.hass, self.m.entry)
        recovered.store.async_load.return_value = deepcopy(self.m.data)
        self.hass.data[self.runtime_module.DOMAIN]["test"] = recovered
        self.now += timedelta(seconds=90)
        await recovered.load()
        await recovered.run()
        self.assertEqual(recovered.status[LIGHT]["level"], 100)
        self.assertFalse(recovered.input_reports)
        self.now += timedelta(seconds=31)
        await recovered.run()
        self.assertEqual(recovered.status[LIGHT]["level"], 50)

    async def test_group_follow_respects_individual_authority(self):
        cfg = deepcopy(self.m.cfg)
        other = "light.second"
        cfg["lights"][LIGHT]["live"] = True
        cfg["lights"][other] = dict(cfg["lights"][LIGHT], guard="sensor.shared")
        self.hass.states[other] = NS(state="off", attributes={})
        self.hass.states["sensor.shared"] = NS(state="on")
        self.hass.states["switch.key"] = NS(state="on")
        cfg["groups"] = {"both": dict(name="Both", members=[LIGHT, other])}
        cfg["inputs"] = [dict(id="switch", command="follow", kind="change",
                              entity="switch.key", axis="group", target="both")]
        await self.m.run("save", 0, cfg)
        await self.m.run("mode", "control")
        self.hass.states["sensor.shared"].state = "off"
        await self.m.run("trigger", "switch.key", dict(
            old_state=NS(state="off"), new_state=NS(state="on")))
        self.assertEqual(self.m.input_reports["switch"]["result"], "partial")
        self.assertEqual(self.m.status[LIGHT]["level"], 100)
        self.assertNotIn(other, self.m.data["state"]["manual"])

    async def test_stable_lux_and_sensor_loss(self):
        sensor = self.hass.states["sensor.lux"] = NS(state="55")
        opts = dict(command="on", meter="sensor.lux", lux=20, clear_lux=40, dwell=10)
        await self.bind_inputs(dict(id="key", **opts), dict(id="hold", missing_lux="keep", **opts),
                               dict(id="off", command="off", meter="sensor.lux", lux=20))
        m = self.m
        await m.run("mode", "control")

        async def sample(value, seconds):
            self.now += timedelta(seconds=seconds)
            sensor.state = value
            await m.run()
            return m.lux["key"]["dark"]

        self.assertFalse(await sample("20", 1))
        self.assertIsNotNone(m.lux["key"]["until"])
        await m.run("input", "key")
        self.assertEqual(m.input_reports["key"]["result"], "skipped")
        self.assertFalse(await sample("25", 5))
        self.assertIsNone(m.lux["key"]["until"])
        self.assertFalse(await sample("10", 6))
        self.assertTrue(await sample("10", 10))
        self.assertNotIn(LIGHT, m.data["state"]["manual"])
        self.assertTrue(await sample("500", 1))
        self.assertTrue(await sample("40", 3))
        self.assertTrue(await sample("41", 10))
        self.assertFalse(await sample("41", 10))
        self.assertFalse(await sample("15", 1))
        self.assertTrue(await sample("15", 10))
        self.assertFalse(await sample("unavailable", 1))
        self.assertTrue(m.lux["hold"]["dark"])
        await m.run("input", "hold")
        self.assertEqual(m.status[LIGHT]["level"], 100)
        await m.run("input", "off")
        self.assertEqual(m.status[LIGHT]["level"], 0)

    async def test_invalid_lux_range(self):
        with self.assertRaisesRegex(ValueError, "input_lux"):
            await self.bind_inputs(dict(id="key", command="on", meter="sensor.lux",
                                        lux=30, clear_lux=25))

    async def test_history_restart_cap_clear_and_config_rollback(self):
        m = self.m
        before = deepcopy(m.cfg)
        new = deepcopy(before)
        new["journal"] = dict(days=1, limit=3)
        new["lights"][LIGHT]["manual"] = 60
        await m.run("save", 0, new)
        self.assertEqual(m.data["previous"]["cfg"], before)
        with self.assertRaisesRegex(ValueError, "configuration changed"):
            await m.run("save", 0, before)
        await m.run("manual", LIGHT, 60)
        await m.run("manual", LIGHT, None)
        self.assertEqual(len(m.journal.rows), 3)
        self.assertTrue(any(r["origin"] == "manual" for r in m.journal.rows))
        await m.journal.flush()
        saved = deepcopy(m.journal.store.async_save.await_args.args[0])
        m.journal.store.async_load.return_value = saved
        m.journal.rows = []
        await m.journal.load()
        self.assertEqual(m.journal.rows, saved)
        m.journal.store.async_delay_save.reset_mock()
        await m.run()
        m.journal.store.async_delay_save.assert_not_called()
        self.now += timedelta(days=2)
        await m.run()
        self.assertTrue(all(x["at"] >= self.now.timestamp()-86400 for x in m.journal.rows))
        await m.journal.flush(clear=True)
        self.assertFalse(m.journal.rows)
        m.journal.store.async_save.assert_awaited_with([])
        await m.run("save", 1, m.data["previous"]["cfg"])
        self.assertEqual(m.cfg, before)
        self.assertEqual(m.data["previous"]["cfg"], new)

    async def test_journal_failure_isolated(self):
        m = self.m
        m.journal.store.async_save.side_effect = OSError("disk")
        with self.assertLogs("glm.journal", level="WARNING"):
            await m.journal.flush()
        await m.run("session", "arrival", True)
        self.assertEqual(m.status[LIGHT]["level"], 75)
        self.assertTrue(m.journal.error)

    async def test_public_views_and_winner(self):
        from glm.public_data import catalog, snapshot

        m = self.m
        other = "light.other"
        cfg = deepcopy(m.cfg)
        cfg["lights"][other] = dict(cfg["lights"][LIGHT], profile="other")
        cfg["profiles"]["other"] = deepcopy(cfg["profiles"]["access"])
        cfg["zones"] = {"pool": dict(name="Pool", members=[LIGHT, other])}
        cfg["groups"] = {"front": dict(name="Front", members=[LIGHT], zones=["pool"])}
        cfg["effects"]["second"] = dict(cfg["effects"]["arrival"], priority=70,
                                         name="Second", blocked=["arrival"])
        await m.run("save", 0, cfg)
        await m.run("session", "arrival", True)
        await m.run("session", "second", True)
        data = snapshot(m)
        self.assertTrue(data["multiple"])
        self.assertIsNone(data["current"])
        self.assertEqual(data["zones"]["pool"]["known"], 1)
        self.assertEqual(data["zones"]["pool"]["total"], 2)
        self.assertEqual(data["groups"]["front"]["target"], 75)
        self.assertEqual(data["groups"]["front"]["total"], 2)
        self.assertEqual(data["groups"]["front"]["zone_ids"], ["pool"])
        self.assertEqual(data["lights"][LIGHT]["source"], "second")
        self.assertEqual(data["lights"][LIGHT]["effective"], "blocked")
        candidates = {c["id"]: c for c in m.status[LIGHT]["candidates"]}
        self.assertEqual(candidates["arrival"]["blocked_by"], "second")
        self.assertEqual(candidates["second"]["reason"], "winner")
        self.assertEqual(len(list(catalog(cfg))), 10)
        self.call.assert_not_called()

    async def test_history_delivery_phases(self):
        m = self.m
        cfg = deepcopy(m.cfg)
        cfg["lights"][LIGHT]["live"] = True
        await m.run("save", 0, cfg)
        await m.run("mode", "control")
        self.assertEqual(sum(r["result"] == "sent" for r in m.journal.rows), 1)
        self.hass.states[LIGHT].state = "on"
        self.hass.states[LIGHT].attributes["brightness"] = 128
        self.now += timedelta(seconds=4)
        await m.run()
        self.assertEqual(m.journal.rows[-1]["result"], "confirmed")
