"""One Android Auto compatible switch per effect."""

from homeassistant.components.switch import SwitchEntity
from homeassistant.core import callback

from .runtime import DOMAIN


async def async_setup_entry(hass, entry, async_add_entities):
    m = hass.data[DOMAIN][entry.entry_id]
    known = set()

    @callback
    def discover():
        new = set(m.cfg["effects"]) - known
        known.update(new)
        if new:
            async_add_entities([Effect(m, key) for key in sorted(new)])

    m.listeners.add(discover)
    entry.async_on_unload(lambda: m.listeners.discard(discover))
    discover()


class Effect(SwitchEntity):
    _attr_should_poll = False

    @property
    def icon(self):
        effect = self.manager.cfg["effects"].get(self.key, {})
        return effect.get("icon") or "mdi:lightbulb-group-outline"

    def __init__(self, m, key):
        self.manager = m
        self.key = key
        self._attr_unique_id = f"{m.entry.entry_id}_effect_{key}"

    async def async_added_to_hass(self):
        self.manager.listeners.add(self.refresh)
        self.async_on_remove(lambda: self.manager.listeners.discard(self.refresh))

    @callback
    def refresh(self):
        self.async_write_ha_state()

    @property
    def name(self):
        label = self.manager.cfg["effects"].get(self.key, {}).get("name", self.key)
        return f"GLM {self.manager.entry.title} {label}"

    @property
    def available(self):
        return self.manager.cfg["effects"].get(self.key, {}).get("enabled", False)

    @property
    def is_on(self):
        return self.key in self.manager.data["state"].get("sessions", {})

    @property
    def extra_state_attributes(self):
        effects = self.manager.cfg["effects"]
        item = effects.get(self.key, {})
        pending = [c["reason"] for row in getattr(self.manager, "status", {}).values()
                   for c in row.get("candidates", []) if c["id"] == self.key
                   and c["reason"] in ("waiting_night", "condition_unknown")]
        return dict(
            pending_count=len(pending),
            pending_unknown="condition_unknown" in pending,
            effect=self.key,
            glm_action=True,
            action_name=item.get("name", self.key),
            action_kind=item.get("kind"),
            icon_color=item.get("icon_color") or None,
            display_order=item.get("display_order", 0),
            display_index=list(effects).index(self.key) if item else -1,
            quick_visible=item.get("quick_visible", True)
            and item.get("enabled", False),
            entry_id=self.manager.entry.entry_id,
            glm_entry_name=self.manager.entry.title,
            **self.manager.data["state"].get("sessions", {}).get(self.key, {}),
        )

    async def async_turn_on(self, **kwargs):
        await self.manager.run("session", self.key, True)

    async def async_turn_off(self, **kwargs):
        await self.manager.run("session", self.key, False)
