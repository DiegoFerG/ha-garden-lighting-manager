# Cards for Garden and other GLM installations

Physical input gestures and lux conditions, individual control permissions, configuration review and recovery, decision history, public sensors and optional energy monitoring. Enable energy monitoring in GLM to use `custom:glm-energy`.

**English** · [Español](../tarjetas-glm.md) · [Documentation index](index.md)

All GLM cards use the same JavaScript module as `custom:glm-actions`. After installing GLM, restart Home Assistant, update the `?v=` parameter of the existing `/global_lighting_manager/glm-actions.js` resource, and reload the browser once. Do not register the module twice.

On the dashboard, choose **Edit → Add card**, search for GLM and select the installation. If names are duplicated, use the entry identifier to distinguish them.

| Card | Content |
| --- | --- |
| `custom:glm-summary` | Mode, lights on vs total, profile, scene, next transition and active actions, including those hidden from quick actions |
| `custom:glm-next-change` | First scheduled change for the selection in Home Assistant's local time zone, grouping matching lights |
| `custom:glm-lights` | State, target, source, phase, available power and individual controls |
| `custom:glm-diagnostics` | Issues with selected lights and general engine and calendar alerts |
| `custom:glm-timeline` | Read-only schedule forecast for the selected lights over 12, 24 or 48 hours |
| `custom:glm-actions` | Quick actions |
| `custom:glm-energy` | Optional energy monitoring and period details |
| `custom:glm-interventions` | Active overrides and expiry |
| `custom:glm-decisions` | Recent decisions from the journal |

The forecast represents the base schedule. An action, manual command or block can change the effective brightness. During an ongoing transition, a brightness difference alone does not generate an alert.

## Language

The GLM cards and their visual editors read the current user's Home Assistant frontend language (`hass.language`). Spanish language variants (such as `es`) use Spanish labels; all other languages fall back to English. No separate installation, language selector or duplicated dashboard is required. Dates, times and numeric values are formatted using the frontend language where applicable; scheduled changes use Home Assistant's configured time zone.

User-defined light names and aliases, action and scene names, and custom card titles remain as saved. The card-picker registration displays bilingual names or descriptions. Changing the user's Home Assistant language updates the card labels when its frontend state is refreshed; if necessary, reload the dashboard. The source supports these two languages; it does not automatically translate into other languages.

## Configuration

Combine a zone and a group to view their intersection. Leave the individual selection empty to include future lights. Filters apply to lights and to actions that have targets in the selection. Engine alerts and mode apply to the entire installation.

Example of a manual card. Replace identifiers with those for your installation, or select them in the editor.

```yaml
type: custom:glm-lights
entry_id: "YOUR_ENTRY_ID"
title: Terrace
size: 16
color: "#03a9f4"
details: true
controls: false
lights:
  - light.farol
power_entities:
  light.farol: sensor.farol_potencia
```

- The editor supports title, text size, title color and detail settings. Resetting the layout preserves filters.
- Power is detected if the same device has a single sensor in W. Use `power_entities` in YAML to specify a particular sensor if there are several. The light attributes `power_w` and `current_power_w` are also supported.
- In Diagnostics, enable **Hide when healthy** (`hide_ok: true`) to hide content when there are no alerts. Disable this option to check the card.
- In Lights, **Show controls** requires an administrator to send commands. In Control mode, On requests the manual brightness, Off requests 0 and Auto removes the manual command. GLM processes all three through `global_lighting_manager.set_light`. They may physically operate the lights. For the first check, use `controls: false`.

### Timeline

Select **GLM · Cronología / Timeline** in the card picker. Choose a 12, 24 or 48-hour time span and optionally filter by zone, group or individual lights. The card forecasts the base schedule, not future manual interventions or active overrides. It groups matching intervals while keeping each light's individual level, including zero. A calendar lookup can make a forecast uncertain.

```yaml
type: custom:glm-timeline
entry_id: "YOUR_ENTRY_ID"
hours: 24
details: true
```

## Validation

Check on mobile and desktop that the preview matches the saved dashboard after navigating to another view and back. Compare times against the GLM panel. Test filters with two independent cards and confirm that the actions card retains its layout. Using a simulated light, check alerts when availability is lost and recovered.

## Light presentation

In the Lights editor, select List, Grid, Compact or Ultra compact. Previous cards retain List. In Compact, expand Control to access commands. In Grid, the ring represents actual brightness and the target is shown separately. Grid and Ultra compact use a maximum column count that adapts to available space. The YAML value for Ultra compact is `view: ultra`.

Under Names and icons per light, enter an alias and an MDI icon for each entity. Leaving a field blank restores the Home Assistant value. Changes affect only that card.

```yaml
type: custom:glm-lights
entry_id: "YOUR_ENTRY_ID"
view: grid
columns: 3
size: 14
on_color: "#ffb300"
controls: false
light_names:
  light.farol: "Lantern 001"
light_icons:
  light.farol: mdi:outdoor-lamp
```

The summary includes a mode label, scene and action icons and a countdown to the next transition. Power is calculated in W for the selection. Missing readings are indicated as partial coverage. A shared sensor is counted only once. If a meter includes other loads, its reading is for the entire circuit. If no readings are available, a dash is displayed.

<a name="updating-to-the-stable-release"></a>

## Updating Global

Updates within the same Global installation retain card configuration. A reinstall from Garden creates a new entry ID: select the new installation in each card and update external automation references. See the [Garden migration guide](migration-global.md).

1. Back up Home Assistant and the dashboard configuration.
2. In HACS or Marketplace, install `v0.21.0-beta.6`. Restart Home Assistant.
3. In **Settings → Dashboards → Resources**, edit the existing JavaScript module. The six cards (including quick actions) share one URL.

   ```text
   /global_lighting_manager/glm-actions.js?v=0.21.0-beta.6
   ```

4. Reload the browser and reopen the mobile app. Check that the Lights editor offers List, Grid, Compact and Ultra compact. The URL parameter refreshes the cache. Verify the installed version in the update manager.
5. Compare the summary data with the GLM panel. Installation mode and effective authority per light can differ during an external block. Verify that expected control is restored after restarting.

### Validation of issue #8

- In a Home Assistant installation with three lights, the user confirmed that Grid worked after configuring it on Android. Control recovery after restart was observed.
- Chromium tests with simulated states covered widths of 320, 390 and 1280 pixels, light and dark themes, two installations with the same name, zone and group filters, addition of a light, loss and recovery of availability and card reconnection. Diagnostics remained hidden during a normal transition and reappeared when a light was lost.
- Panel tests cover simulated commands, permission and mode blocks, timers, and partial or shared power readings.

### Checks after installing the stable release

Verify on mobile and desktop that the selection, aliases and columns are preserved after changing views. Check the local time of the next change and each light's target. Check Diagnostics first with hiding disabled. Use a test installation to simulate availability loss or send commands. In Control mode, commands can operate real devices.

To roll back, restore the previous backup and the matching resource URL. Reload the clients.
