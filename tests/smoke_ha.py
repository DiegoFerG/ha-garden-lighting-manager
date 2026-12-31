"""Exercise Home Assistant's actual config flow, entities and unload in a temporary instance."""

import asyncio
import json
import shutil
import tempfile
from inspect import unwrap
from pathlib import Path
from types import SimpleNamespace

from homeassistant import bootstrap, config_entries
from homeassistant.components.lovelace import LOVELACE_DATA
from homeassistant.runner import RuntimeConfig
from homeassistant.util import dt as dt_util

DOMAIN = "global_lighting_manager"


async def smoke(folder):
    Path(folder, "configuration.yaml").write_text(
        "http:\n  server_host: 127.0.0.1\n  server_port: 19123\nfrontend:\n"
    )
    hass = await bootstrap.async_setup_hass(
        RuntimeConfig(config_dir=folder, skip_pip=True)
    )
    assert hass is not None
    try:
        await hass.async_start()
        hass.states.async_set("light.preview", "off")
        resources = hass.data[LOVELACE_DATA].resources
        module = "/global_lighting_manager/glm-actions.js"
        item = await resources.async_create_item(
            {"url": "/garden_lighting_manager/glm-actions.js?v=old", "res_type": "module"}
        )
        flow = await hass.config_entries.flow.async_init(
            DOMAIN, context={"source": config_entries.SOURCE_USER}
        )
        assert flow["type"] == "form", flow
        result = await hass.config_entries.flow.async_configure(
            flow["flow_id"], {"name": "Preview", "lights": ["light.preview"]}
        )
        assert result["type"] == "create_entry", result
        await hass.async_block_till_done()
        manifest = Path(folder, "custom_components", DOMAIN, "manifest.json")
        version = json.loads(await asyncio.to_thread(manifest.read_text))["version"]
        updated = next(x for x in resources.async_items() if x["id"] == item["id"])
        assert updated["url"] == module + "?v=" + version, updated
        entry = result["result"]
        assert entry.state == config_entries.ConfigEntryState.LOADED, entry.state
        manager = hass.data[DOMAIN][entry.entry_id]
        assert hass.services.has_service(DOMAIN, "run_input")
        assert manager.status["light.preview"]["gate"] == "observe"
        from custom_components.global_lighting_manager import ws, ws_plan
        from custom_components.global_lighting_manager.calendar import SceneCalendar

        calendar = SceneCalendar(manager)
        await calendar.async_update()
        assert calendar.event and calendar.event.start < calendar.event.end
        replies = []
        errors = []
        conn = SimpleNamespace(
            user=SimpleNamespace(is_admin=False),
            send_result=lambda _, value: replies.append(value),
            send_error=lambda _, code, detail: errors.append(code),
        )
        today = dt_util.now().date().isoformat()
        msg = dict(entry=entry.entry_id, id=1, op="support", start=today, end=today)
        await unwrap(ws_plan)(hass, conn, msg)
        assert errors == ["unauthorized"] and not replies
        conn.user.is_admin = True
        draft = json.loads(json.dumps(manager.cfg))
        draft["lights"]["light.preview"].update(live=True, exclude_global=True)
        await unwrap(ws)(hass, conn, dict(msg, op="review", key=manager.data["revision"], value=draft))
        assert not replies[-1]["grants"]["light.preview"]["send"]
        assert not manager.cfg["lights"]["light.preview"]["live"]
        await unwrap(ws_plan)(hass, conn, msg)
        assert "light.preview" not in json.dumps(replies[-1])
        assert replies[-1]["lights"]["light1"]["decision"]["actual"] == 0
        await unwrap(ws_plan)(hass, conn, dict(msg, op="week"))
        assert replies[-1]["choices"] and replies[-1]["rows"]
        await unwrap(ws_plan)(hass, conn, dict(msg, op="timeline", hours=24))
        assert "choices" not in replies[-1] and replies[-1]["rows"]
        assert hass.states.get("light.preview").state == "off"
        switches = [
            s
            for s in hass.states.async_all("switch")
            if s.attributes.get("effect") == "arrival"
        ]
        assert len(switches) == 1, switches
        await hass.services.async_call(
            "switch", "turn_on", {"entity_id": switches[0].entity_id}, blocking=True
        )
        assert manager.status["light.preview"]["level"] == 75
        assert hass.states.get("light.preview").state == "off"
        binding = dict(id="demo", kind="service", command="on", axis="light", target="light.preview")
        await manager.run("save", manager.data["revision"], dict(manager.cfg, inputs=[binding]))
        await hass.services.async_call(
            DOMAIN, "run_input", {"entry_id": entry.entry_id, "input_id": "demo"}, blocking=True
        )
        assert manager.input_reports["demo"]["result"] == "inactive"
        assert hass.states.get("light.preview").state == "off"
        public = [s.attributes for s in hass.states.async_all("sensor")
                  if s.attributes.get("entry_id") == entry.entry_id and s.attributes.get("schema_version") == 1]
        assert len(public) == 2, public
        assert any("light.preview" in a.get("lights", {}) for a in public)
        assert any(a.get("scenes") and "overrides" in a["scenes"][0] for a in public)
        # Exercise the real HA registry, storage, state classes and admin endpoint.
        draft = json.loads(json.dumps(manager.cfg))
        draft["energy"] = True
        draft["lights"]["light.preview"]["meter"] = {"power":"sensor.test_glm_w","alerts":True}
        hass.states.async_set("sensor.test_glm_w","12",{"unit_of_measurement":"W"})
        await manager.run("save",manager.data["revision"],draft)
        from datetime import timedelta
        now = dt_util.now()
        manager.energy.update(now-timedelta(seconds=30))
        manager.energy.update(now)
        await hass.async_block_till_done()
        await unwrap(ws)(hass,conn,dict(msg,op="energy",key="day"))
        assert replies[-1]["watts"] == 12, replies[-1]
        assert manager.energy.ledger.data["total"] > 0
        assert any(s.attributes.get("glm_energy_entry")==entry.entry_id and
                   s.attributes.get("state_class")=="total_increasing" for s in hass.states.async_all("sensor"))
        assert any("reason" in s.attributes and "alarm" in s.attributes for s in hass.states.async_all("binary_sensor"))
        await manager.run("save", manager.data["revision"], dict(manager.cfg, energy=False))
        await unwrap(ws)(hass,conn,dict(msg,op="energy",key="day"))
        assert replies[-1]["enabled"] is False and replies[-1]["watts"] is None
        manager.energy.update(now)
        assert not manager.energy.ledger.live
        assert await hass.config_entries.async_unload(entry.entry_id)
        assert await hass.config_entries.async_setup(entry.entry_id)
        reloaded = hass.data[DOMAIN][entry.entry_id]
        assert reloaded.energy.ledger.data["total"] > 0
        assert any(row.get("binding") == "demo" for row in reloaded.journal.rows)
        assert len(reloaded.data["revisions"]) >= 2
        assert reloaded.data["previous"]["revision"] < reloaded.data["revision"]
        assert await hass.config_entries.async_unload(entry.entry_id)
    finally:
        await hass.async_stop()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as folder:
        shutil.copytree(
            Path(__file__).resolve().parents[1] / "custom_components",
            Path(folder) / "custom_components",
        )
        asyncio.run(smoke(folder))
