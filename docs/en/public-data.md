# GLM public data · schema version 1

**English** · [Español](../datos-publicos.md) · [Index](index.md)

Use actual entity IDs from your installation. Both sensors expose `schema_version: 1` and `entry_id`. Compatible changes may add fields; removing fields or changing their meaning requires another schema version. Absolute timestamps are Unix UTC seconds, transition durations are seconds, and brightness values are percentages. Null means missing or not applicable. Zero brightness means off. Reading locally calculated information never sends commands.

## Overview

- State: ID of the sole base scene, `multiple` for several, or unknown without a scene. `current` is the sole scene or null. `scenes` lists active bases with `profile_id, profile, program, id, name, icon, color, start, next, count`. Rule IDs are stable within their schedule. `program` is the exception name or null for default. Scene `next` indicates the next scheduled transition; summary `next` is the first known transition or expiry.
- `lights[entity_id]` includes `profile_id, program, scene_id, scene, scheduled, actual, target, source, name, effective, gate, authority, allowed, forced, policy, delivery, end, next, actions, incident`. `source` is profile, hold, manual or the action ID. `effective` distinguishes profile, hold, manual, forced, action, external and blocked. Configured permission is `allowed`; inspect `gate` and `delivery` for whether GLM could act. Matching reported state can be confirmed without sending a command.
- In 0.21, light fields also include `profile, scheduled_enabled, next_scene_at, next_target, reasons`. `next_scene_at` is scheduled changes only, unlike `next` which can include expiry.
- `zones[id]` and `groups[id]` contain `name, total, known, on, actual, target, target_known, actions, next, incidents`. Zones also expose `parent` (empty for roots); groups expose `zone_ids`, the explicitly linked zones. Effective membership includes descendants and direct individual lights. The legacy summary exposes `zone_parents`, `group_zones` and effective member lists in `collections`. Each member counts once per collection; do not sum overlapping collections. Averages exclude missing data, include zero and return null without samples. `known` and `target_known` indicate coverage. `actions` lists candidate action IDs without explicit inhibition.

## Scene catalog

The state counts configured scenes. `scenes` lists `profile_id, profile, program, id, name, enabled, icon, color, level, overrides, transition, transitions`. Override maps use entity IDs. Without a dedicated transition, the light's transition is inherited. The catalog updates with each configuration revision, separately from dynamic readings. Large attributes of both sensors are excluded from Recorder history.

## Examples

In a Home Assistant Markdown card, substitute the sensor and light IDs.

```jinja
{% set s = 'sensor.glm_jardin_overview' %}
{% set c = state_attr(s, 'current') %}
{% set l = (state_attr(s, 'lights') or {}).get('light.jardin_o01') %}
{% if c %}<ha-icon icon="{{ c.icon or 'mdi:lightbulb' }}"></ha-icon> {{ c.name }}
{% elif state_attr(s, 'multiple') %}Multiple scenes{% else %}No scene{% endif %}
{% if l %}
Base {{ l.scheduled }} % · {{ l.effective }} · Target {{ l.target }} % · Actual {{ l.actual if l.actual is not none else '—' }} %
{% if l.next %}Next change {{ l.next | timestamp_custom('%H:%M') }}{% endif %}
{% endif %}
```

In an external card, use the state object provided by Home Assistant.

```js
const info = hass.states["sensor.glm_jardin_overview"]?.attributes;
if (info?.schema_version === 1) {
  const zone = info.zones?.piscina;
  this.textContent = zone ? zone.on + " on of " + zone.known + " with readings" : "No data";
}
```
