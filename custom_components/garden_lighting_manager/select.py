"""Master control independent of the configured light permissions."""

from homeassistant.components.select import SelectEntity
from homeassistant.exceptions import HomeAssistantError

from .manager_entity import ManagerEntity
from .runtime import DOMAIN, MODES


async def async_setup_entry(hass, entry, async_add_entities):
    async_add_entities([Mode(hass.data[DOMAIN][entry.entry_id], "mode", "Mode")])


class Mode(ManagerEntity, SelectEntity):
    _attr_options = list(MODES)
    _attr_icon = "mdi:lightbulb-auto"

    @property
    def current_option(self):
        return self.manager.mode

    async def async_select_option(self, option):
        try:
            await self.manager.run("mode", option)
        except ValueError as err:
            raise HomeAssistantError(str(err)) from err
