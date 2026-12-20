"""Configure a named set of lights."""

import voluptuous as vol
from homeassistant import config_entries
from homeassistant.helpers import selector


class GardenFlow(config_entries.ConfigFlow, domain="garden_lighting_manager"):
    """Register a set of lights for observation."""

    VERSION = 1

    async def async_step_user(self, user_input=None):
        errors = {}
        if user_input is not None:
            name = user_input["name"].strip()
            if name and user_input["lights"]:
                return self.async_create_entry(title=name, data=user_input)
            errors["base"] = "missing"
        return self.async_show_form(
            step_id="user",
            data_schema=vol.Schema(
                {
                    vol.Required("name"): str,
                    vol.Required("lights"): selector.EntitySelector(
                        selector.EntitySelectorConfig(domain="light", multiple=True)
                    ),
                }
            ),
            errors=errors,
        )
