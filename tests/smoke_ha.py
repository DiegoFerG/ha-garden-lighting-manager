"""Exercise Home Assistant's actual config flow, entities and unload in a temporary instance."""

import asyncio
import shutil
import tempfile
from pathlib import Path

from homeassistant import bootstrap, config_entries
from homeassistant.runner import RuntimeConfig

DOMAIN = "garden_lighting_manager"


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
        flow = await hass.config_entries.flow.async_init(
            DOMAIN, context={"source": config_entries.SOURCE_USER}
        )
        assert flow["type"] == "form", flow
        result = await hass.config_entries.flow.async_configure(
            flow["flow_id"], {"name": "Preview", "lights": ["light.preview"]}
        )
        assert result["type"] == "create_entry", result
        await hass.async_block_till_done()
        entry = result["result"]
        assert entry.state == config_entries.ConfigEntryState.LOADED, entry.state
        manager = hass.data[DOMAIN][entry.entry_id]
        assert manager.status["light.preview"]["gate"] == "observe"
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
