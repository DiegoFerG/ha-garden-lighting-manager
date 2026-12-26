"""Garden Lighting Manager."""

import asyncio
import logging
from datetime import timedelta
from pathlib import Path

import voluptuous as vol
from homeassistant.components import (
    frontend,
    panel_custom,
    persistent_notification,
    websocket_api,
)
from homeassistant.components.http import StaticPathConfig
from homeassistant.const import EVENT_HOMEASSISTANT_STARTED, Platform
from homeassistant.core import CoreState
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.helpers.storage import Store

from .resources import sync_module
from .runtime import DOMAIN, Manager

PLATFORMS = [Platform.SENSOR, Platform.SWITCH, Platform.SELECT, Platform.BINARY_SENSOR]
CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


async def async_setup(hass, config):
    hass.data[DOMAIN] = {}
    websocket_api.async_register_command(hass, ws)
    from homeassistant.loader import async_get_integration

    version = str((await async_get_integration(hass, DOMAIN)).version)

    async def refresh_resource(event=None):
        try:
            from homeassistant.components.lovelace import LOVELACE_DATA

            await sync_module(hass.data.get(LOVELACE_DATA), version)
        except Exception:
            logging.getLogger(__name__).exception(
                "Could not update GLM dashboard module. Check Lovelace resources"
            )

    if hass.state == CoreState.running:
        await refresh_resource()
    else:
        hass.bus.async_listen_once(EVENT_HOMEASSISTANT_STARTED, refresh_resource)

    url = "/garden_lighting_manager/panel.js"
    await hass.http.async_register_static_paths(
        [
            StaticPathConfig(
                "/garden_lighting_manager/" + name,
                str(Path(__file__).parent / name),
                False,
            )
            for name in ("panel.js", "glm-actions.js")
        ]
    )
    settings = Store(hass, 1, DOMAIN + ".sidebar")
    sidebar_lock = asyncio.Lock()

    async def register(visible):
        await panel_custom.async_register_panel(
            hass,
            "garden-lighting",
            "glm-panel",
            sidebar_title="GLM" if visible else None,
            sidebar_icon="mdi:outdoor-lamp",
            module_url=url + "?v=" + version,
            require_admin=True,
        )

    visible = (await settings.async_load() or {}).get("visible", True)
    await register(visible)

    async def visibility(call):
        nonlocal visible
        async with sidebar_lock:
            new = call.data["visible"]
            if new == visible:
                return
            frontend.async_remove_panel(hass, "garden-lighting")
            try:
                await register(new)
                await settings.async_save({"visible": new})
            except Exception:
                frontend.async_remove_panel(
                    hass, "garden-lighting", warn_if_unknown=False
                )
                await register(visible)
                raise
            visible = new

    async def control(call):
        manager = hass.data[DOMAIN].get(call.data["entry_id"])
        if not manager:
            raise HomeAssistantError("Unknown GLM entry")
        try:
            if call.service == "retry_light":
                await manager.run("retry", call.data["light"])
            else:
                selection = {
                    k: call.data[k]
                    for k in ("light", "zone", "group")
                    if k in call.data
                }
                await manager.run("targets", selection, call.data.get("brightness"))
        except (ValueError, KeyError) as err:
            raise HomeAssistantError(str(err)) from err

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
    async_register_admin_service(
        hass,
        DOMAIN,
        "set_panel_visible",
        visibility,
        schema=vol.Schema({vol.Required("visible"): vol.Boolean()}),
    )
    async_register_admin_service(
        hass,
        DOMAIN,
        "set_light",
        control,
        schema=vol.Schema(
            {
                vol.Required("entry_id"): str,
                vol.Optional("light"): cv.entity_id,
                vol.Optional("zone"): str,
                vol.Optional("group"): str,
                vol.Optional("brightness"): vol.All(int, vol.Range(min=0, max=100)),
            }
        ),
    )
    async_register_admin_service(
        hass,
        DOMAIN,
        "retry_light",
        control,
        schema=vol.Schema(
            {vol.Required("entry_id"): str, vol.Required("light"): cv.entity_id}
        ),
    )
    return True


@websocket_api.websocket_command(
    {
        vol.Required("type"): "garden_lighting_manager/control",
        vol.Optional("entry"): str,
        vol.Optional("op", default="read"): vol.In(
            ["read", "preview", "save", "manual", "session", "mode", "retry"]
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
        last = None

        def alert():
            nonlocal last
            incidents = manager.incidents()
            if incidents == last:
                return
            ident = DOMAIN + "_" + entry.entry_id
            if incidents:
                persistent_notification.async_create(
                    hass,
                    "\n\n".join(incidents)
                    + "\n\n[Diagnóstico](/garden-lighting?section=log)",
                    "GLM · " + entry.title,
                    ident,
                )
            else:
                persistent_notification.async_dismiss(hass, ident)
            last = incidents

        manager.listeners.add(alert)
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
    persistent_notification.async_dismiss(hass, DOMAIN + "_" + entry.entry_id)
    await Manager(hass, entry).store.async_remove()
