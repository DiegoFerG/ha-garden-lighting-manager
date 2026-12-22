"""Garden Lighting Manager."""

from datetime import timedelta
from pathlib import Path

import voluptuous as vol
from homeassistant.components import panel_custom, websocket_api
from homeassistant.components.http import StaticPathConfig
from homeassistant.const import EVENT_HOMEASSISTANT_STARTED, Platform
from homeassistant.core import CoreState
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.event import async_track_time_interval

from .runtime import DOMAIN, Manager

PLATFORMS = [Platform.SENSOR, Platform.SWITCH, Platform.SELECT, Platform.BINARY_SENSOR]
CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


async def async_setup(hass, config):
    hass.data[DOMAIN] = {}
    websocket_api.async_register_command(hass, ws)
    url = "/garden_lighting_manager/panel.js"
    await hass.http.async_register_static_paths(
        [StaticPathConfig(url, str(Path(__file__).parent / "panel.js"), False)]
    )
    await panel_custom.async_register_panel(
        hass,
        "garden-lighting",
        "glm-panel",
        sidebar_title="GLM",
        sidebar_icon="mdi:outdoor-lamp",
        module_url=url + "?v=0.12.1",
        require_admin=True,
    )

    async def activate(call):
        managers = hass.data[DOMAIN]
        manager = managers.get(call.data["entry_id"])
        if not manager:
            raise HomeAssistantError("Unknown GLM entry")
        try:
            await manager.run("session", call.data["effect"], call.data["active"])
        except (KeyError, ValueError) as err:
            raise HomeAssistantError("Unknown or disabled effect") from err

    from homeassistant.helpers.service import async_register_admin_service

    async_register_admin_service(
        hass,
        DOMAIN,
        "set_effect",
        activate,
        schema=vol.Schema(
            {
                vol.Required("entry_id"): str,
                vol.Required("effect"): str,
                vol.Required("active"): vol.Boolean(),
            }
        ),
    )
    return True


@websocket_api.websocket_command(
    {
        vol.Required("type"): "garden_lighting_manager/control",
        vol.Optional("entry"): str,
        vol.Optional("op", default="read"): vol.In(
            ["read", "preview", "save", "manual", "session", "mode"]
        ),
        vol.Optional("key"): vol.Any(str, int),
        vol.Optional("value"): vol.Any(dict, bool, int, float, None),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws(hass, connection, msg):
    managers = hass.data[DOMAIN]
    entries = {k: m.entry.title for k, m in managers.items()}
    m = managers.get(msg.get("entry", next(iter(entries), None)))
    if not m:
        connection.send_result(msg["id"], dict(entries=entries))
        return
    try:
        if msg["op"] == "preview":
            connection.send_result(msg["id"], m.preview(msg["value"]))
            return
        if msg["op"] != "read":
            if msg["op"] == "session" and type(msg.get("value")) is not bool:
                raise ValueError("active")
            await m.run(msg["op"], msg["key"], msg.get("value"))
        connection.send_result(
            msg["id"],
            dict(
                entries=entries,
                entry=m.entry.entry_id,
                reports=m.reports,
                health=m.diagnostics(),
                calendar_errors=sorted(m.agenda.failed),
                status=m.status,
                log=list(m.log),
                **m.data,
            ),
        )
    except (
        ValueError,
        TypeError,
        KeyError,
        AttributeError,
        OverflowError,
        IndexError,
    ) as err:
        connection.send_error(msg["id"], "invalid_data", str(err))


async def async_setup_entry(hass, entry):
    manager = Manager(hass, entry)
    await manager.load()
    hass.data[DOMAIN][entry.entry_id] = manager
    try:
        await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
        entry.async_on_unload(
            async_track_time_interval(hass, manager.watchdog, timedelta(seconds=10))
        )
        if hass.state == CoreState.running:
            await manager.run()
        else:
            entry.async_on_unload(
                hass.bus.async_listen_once(EVENT_HOMEASSISTANT_STARTED, manager.tick)
            )
    except Exception:
        manager.stop()
        hass.data[DOMAIN].pop(entry.entry_id, None)
        raise
    return True


async def async_unload_entry(hass, entry):
    if await hass.config_entries.async_unload_platforms(entry, PLATFORMS):
        hass.data[DOMAIN].pop(entry.entry_id).stop()
        return True
    return False


async def async_remove_entry(hass, entry):
    await Manager(hass, entry).store.async_remove()
