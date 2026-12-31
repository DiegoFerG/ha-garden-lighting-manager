"""Dynamic action conditions and discovery are compatible with existing backups."""
from copy import deepcopy
from datetime import datetime, timedelta
from unittest import IsolatedAsyncioTestCase
from unittest.mock import patch

import test_runtime
from test_engine import DAY, LIGHT, ZONE, e, schedule


def night(*, all_targets=True, lights=(), groups=(), zones=()):
    return dict(kind="night", elevation=-6, all=all_targets, lights=list(lights),
                groups=list(groups), zones=list(zones))


class DynamicActions(IsolatedAsyncioTestCase):
    asyncSetUp = test_runtime.ManagerTests.asyncSetUp

    async def configure(self, condition, duration=0):
        cfg = deepcopy(self.m.cfg)
        cfg["effects"]["arrival"].update(kind="ambient" if not duration else "temporary",
                                         duration=duration, application=condition)
        await self.m.run("save", self.m.data["revision"], cfg)

    async def test_day_night_dawn_and_restart(self):
        self.now = DAY.replace(hour=12)
        await self.configure(night())
        await self.m.run("session", "arrival", True)
        session = deepcopy(self.m.data["state"]["sessions"]["arrival"])
        self.assertEqual(self.m.status[LIGHT]["level"], 0)
        self.assertEqual(self.m.status[LIGHT]["candidates"][0]["reason"], "waiting_night")
        dusk = schedule.event(*self.m.location, ZONE, DAY.date(), "descending", -6)
        self.now = datetime.fromtimestamp(dusk, ZONE)
        await self.m.run()
        self.assertEqual(self.m.status[LIGHT]["level"], 75)
        self.assertEqual(self.m.data["state"]["sessions"]["arrival"], session)
        saved = deepcopy(self.m.data)
        self.m.store.async_load.return_value = saved
        await self.m.load()
        await self.m.run()
        self.assertEqual(self.m.status[LIGHT]["level"], 75)
        dawn = schedule.event(*self.m.location, ZONE, DAY.date()+timedelta(days=1), "ascending", -6)
        self.now = datetime.fromtimestamp(dawn, ZONE)
        await self.m.run()
        self.assertNotEqual(self.m.status[LIGHT]["source"], "arrival")
        self.assertEqual(self.m.data["state"]["sessions"]["arrival"], session)
        self.call.assert_not_called()

    async def test_cancel_or_expire_before_dusk(self):
        self.now = DAY.replace(hour=12)
        await self.configure(night(), duration=1)
        await self.m.run("session", "arrival", True)
        await self.m.run("session", "arrival", False)
        self.now = DAY.replace(hour=21)
        await self.m.run()
        self.assertNotEqual(self.m.status[LIGHT]["source"], "arrival")
        self.now = DAY.replace(hour=12, minute=5)
        await self.m.run("session", "arrival", True)
        self.now = DAY.replace(hour=21)
        await self.m.run()
        self.assertNotIn("arrival", self.m.data["state"]["sessions"])
        self.assertNotEqual(self.m.status[LIGHT]["source"], "arrival")
        self.call.assert_not_called()

    async def test_unknown_and_authority(self):
        self.now = DAY.replace(hour=12)
        await self.configure(night())
        cfg = deepcopy(self.m.cfg)
        cfg["lights"][LIGHT].update(live=True, guard="sensor.auth", required="HA")
        from types import SimpleNamespace
        self.hass.states["sensor.auth"] = SimpleNamespace(state="HA")
        await self.m.run("save", self.m.data["revision"], cfg)
        await self.m.run("mode", "control")
        self.call.reset_mock()
        await self.m.run("session", "arrival", True)
        self.call.assert_not_called()
        self.now = DAY.replace(hour=21)
        self.hass.states["sensor.auth"].state = "LOGO"
        await self.m.run()
        self.call.assert_not_called()
        self.assertEqual(self.m.status[LIGHT]["level"], 75)
        self.hass.states["sensor.auth"].state = "HA"
        with patch("glm.schedule.night_state", return_value=None):
            await self.m.run()
        self.assertEqual(self.m.status[LIGHT]["candidates"][0]["reason"], "condition_unknown")
        self.assertNotEqual(self.m.status[LIGHT]["source"], "arrival")
        self.call.reset_mock()
        await self.m.run()
        self.assertEqual(self.m.status[LIGHT]["source"], "arrival")
        self.assertEqual(self.call.await_args.args[2]["brightness_pct"],75)

    async def test_mixed_targets_priorities_and_manual(self):
        key="light.other"
        cfg=e.initial([LIGHT,key])
        cfg["groups"]={"outside":{"name":"Outside","members":[LIGHT]}}
        cfg["effects"]["lower"]=dict(cfg["effects"]["arrival"],name="Lower",priority=20,level=30)
        cfg["effects"]["arrival"].update(application=night(all_targets=False,groups=["outside"]),blocked=["lower"])
        e.validate(cfg)
        state={}
        e.session(state,cfg["effects"],"lower",True,1)
        e.session(state,cfg["effects"],"arrival",True,2)
        get=lambda k,condition:e.resolve(cfg,state,k,[],3,application={"arrival":condition})
        self.assertEqual(get(LIGHT,False)["level"],30)
        self.assertEqual(get(key,False)["level"],75)
        self.assertEqual(get(LIGHT,True)["level"],75)
        e.manual(state,LIGHT,10,100)
        self.assertEqual(get(LIGHT,True)["level"],10)
        self.assertNotEqual(get(LIGHT,False)["candidates"][1]["reason"],"waiting_night")

    async def test_discovery_import_validation(self):
        cfg=deepcopy(self.m.cfg)
        cfg["discovery"]={"ignored":["light.other"]}
        cfg["lights"][LIGHT]["purpose"]="path"
        await self.m.run("save",self.m.data["revision"],cfg)
        self.assertEqual(self.m.cfg["discovery"]["ignored"],["light.other"])
        self.assertFalse(self.m.cfg["lights"][LIGHT]["live"])
        self.call.assert_not_called()
        invalid=deepcopy(cfg)
        invalid["effects"]["arrival"]["application"]=night(lights=["light.absent"])
        with self.assertRaises(ValueError):
            e.validate(invalid)
        invalid=deepcopy(cfg)
        invalid["discovery"]["ignored"]=["switch.other"]
        e.validate(invalid)
        invalid["discovery"]["ignored"]=["sensor.other"]
        with self.assertRaises(ValueError):
            e.validate(invalid)
