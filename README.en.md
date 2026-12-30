# Garden Lighting Manager

**0.21.0-beta.2 in development** · [Examples and validation](docs/validation-021.md)

[RC1 validation](docs/rc1-020.md) · [Public data](docs/datos-publicos.md) · [Energy](docs/energia.md)

[Español](README.md) · [Contributing](CONTRIBUTING.md) · [MIT](LICENSE)

**0.20.0 RC1 · Release candidate under validation.** A custom Home Assistant integration for time and solar profiles, temporary effects and individual light decisions. Local checks use simulated devices. Zones and groups were tested in HA in observation mode in 0.6.0. Field tests covered three lights, HA restart, control handover and an extended night selected by calendar.
Configure retries, initial delay and persistent alerts under Lights. Diagnostics tracks HA brightness confirmation. Administrators can use garden_lighting_manager.set_light, retry_light and set_panel_visible. Direct panel access at /garden-lighting remains available when hidden. The [guide](docs/Guia.md) includes dashboard examples and a commissioning checklist.

Overview and Diagnostics offer Observation, Control and Inhibited. New installations start in observation. Existing live installations keep control. Authorize lights individually before activating control, which can send commands immediately. External authority is optional. Dashboards can use the Mode selector (observe, control, inhibited), Healthy, Ready, Last cycle, Cycle duration and Errors.


In **Lights**, search by name or entity and combine zones and groups. **Show all** clears the filters. Expand a light to edit it. In **Profiles**, inherited values show their source. An explicit zero turns a light off or makes a fade immediate. **Assignments** keeps row and column names visible while scrolling. Expand individual lights and the recent log in **Diagnostics**.

## Combined conditions

In Profiles, change the existing weekend schedule to **Combined conditions** and select **Preset · Extended night**. Existing scenes are retained. Choose a holiday calendar and two work calendars, optionally filtering titles. Friday, Saturday or the eve of a holiday qualifies only when both work calendars are free the next day. Disable any separate holiday eve schedule that would otherwise apply. Keep the normal cutoff in the default schedule and the late cutoff on the next day. Nested AND, OR and NOT (none) support weekdays, date ranges and calendar matches or absences. A failed calendar lookup is unknown even under negation. Only a true result selects the schedule.

## Exceptions and scene fades

In **Profiles**, duplicate a schedule and choose **Apply by**. Use an inclusive date range, a single date with the end blank, an annual range (including December–January), or a Home Assistant calendar. An optional case-insensitive title filter narrows the events. Each occupied local day counts, shifted back one day for an eve. Use **Next day** for overnight cutoffs. Exceptions replace the entire weekly schedule for the selected cycle. Highest priority (1–100) wins, then first in the list.

Calendar events are read in memory every 15 minutes and on entity changes. On failure GLM warns, skips that calendar and retries after a minute. Per-light scene fades override scene defaults, then the light setting applies. Blank inherits and zero requests an immediate change (0–300 seconds, device dependent). Actions retain their own fades. Export a backup before updating and restore a matching backup if downgrading.

## Setup

1. Add https://github.com/DiegoFerG/ha-garden-lighting-manager as an Integration in HACS custom repositories and download it. Alternatively, copy `custom_components/garden_lighting_manager` into your HA configuration directory under `custom_components`.
2. Restart HA and add Garden Lighting Manager under Settings → Devices & services. Select a name and lights. Entries from 0.1.0 start in observation mode.
3. Open GLM in the sidebar as an administrator. The overview shows actual and proposed levels. Keep real commands **off** until you have checked ownership and removed conflicting automations.
4. Use Profiles for ordered rules, Lights for assignments and authority guards, Effects for temporary settings, Assignments for per-light exceptions, Diagnostics for recent decisions and Backups for JSON import/export. Imports initially disable writes.

The default Access profile uses sunrise, sunset, a descending −6° solar crossing, 23:15 and 00:15. Use local HH:MM and order rules by cycle. Blank effect targets inherit the selection, −1 excludes a light and 0 explicitly switches it off. A session with a higher priority wins unless blocked. Priority ties use the latest start and then the ID. An arrival session may temporarily override a previous manual off. Repeated ON does not extend it. Cancelling via its switch recomputes each participating light independently.

Each effect gets a switch. Use its attributes to find `entry_id` and `effect` for the admin action `garden_lighting_manager.set_effect`, which also takes a boolean `active`. Optional state triggers respond to transitions, not initial unknown or unavailable values. Use HA automations for advanced conditions. A blank authority guard permits control when real commands are enabled. A configured guard must match exactly. Stop active effects before changing controllers.

The Shelly example under extras is optional, experimental and only for standalone dimmers. Never replace an existing PLC arbitration script. Device credentials belong in local secrets only. Disable control before removing the integration. No physical failover is provided by Home Assistant itself.

## Weekly schedules

Under **Profiles**, add a schedule to copy the default scenes or duplicate an existing variant. Each local weekday can belong to one enabled variant per profile. Unassigned days use the original default schedule. For Friday and Saturday nights select Friday and Saturday, then set the cutoff to **02:00 · Next day**. Saturday's cutoff runs on Sunday. Automatic timing retains the previous midnight inference. Verify the active schedule and next scene in the status panel before enabling live commands.

## Zones and groups

Create overlapping location zones and functional groups under **Zones and groups**. Filter overview cards or select action targets. A light must match at least one selection in each selected category. Changes to membership affect running actions when saved. Individual levels and exclusions are retained and only apply inside the selected scope. Switching back to all or individual targets restores their previous reach. Unlink actions before deleting a set.

Bulk profile assignment affects current members once. Each light keeps one profile and its existing schedule and live permissions. Export settings before upgrading and restore the matching configuration when downgrading.

In **Actions**, use **Find** to search by entity name or ID. The open editor checks draft conditions every second without starting a session. Temporary actions require a new matching transition. **Diagnostics** refreshes every five seconds unless there are unsaved changes. It shows the last recorded automatic outcome per action in memory until reload or action edits. Individual lights can still be inhibited.

## Dynamic action card and scene icons

In Actions choose an MDI icon, optional color, display order (0–9999 ascending) and visibility. Hiding an action preserves its switch and triggers. Display order is independent of priority. Profiles support per-scene icons and colors. Use theme removes the override. Sensor decisions expose scene_icon, scene_icon_color, next_icon and next_icon_color per light.

If the module is missing after restarting HA, add `/garden_lighting_manager/glm-actions.js?v=0.20.0-rc.1` as a JavaScript module dashboard resource. Copy the entry_id attribute from a GLM switch. Add one manual card per instance. Tapping starts or cancels an action and can control real lights.

```yaml
type: custom:glm-actions
entry_id: "YOUR_ENTRY_ID"
```

### Hidden actions and visual editor

From Overview choose **All actions** to access enabled actions temporarily. **Quick only** keeps hidden running sessions separately available for cancellation. In Actions, the crossed-out eye indicates a hidden action. Save or discard edits before starting, testing or cancelling from a collapsed row.

After restarting, GLM updates existing UI-managed resources. For YAML resources, change the suffix to `?v=0.20.0-rc.1` and refresh the browser. Edit your existing card or search for **GLM · Garden Lighting Manager** in the picker. Select an instance by name. Duplicate names include the entry ID. Optional per-card settings are `columns` (1–6), `button_height` (minimum, 64–300 px), `icon_size` (16–96 px), `name_size` (10–36 px), `status_size` (10–32 px) and `active_background` (boolean). Reset layout keeps the entry and dashboard grid settings.

## Lovelace cards

Summary, next change, lights and diagnostics use the same JavaScript resource as quick actions. [Setup guide in Spanish](docs/tarjetas-glm.md).

Install `v0.19.0`, restart Home Assistant and verify the existing JavaScript module URL is `/garden_lighting_manager/glm-actions.js?v=0.20.0-rc.1`. Reload each client. Existing dashboards keep their settings. The lights card defaults to list view. Choose grid, compact or ultra compact in the visual editor. A partial power reading covers only the meters reporting data.

## Availability and authority

Under **Lights → Confirmation and alerts**, set the alert grace period (0–300 seconds, default 0). This delays consolidated unavailability warnings only. Control stops immediately on missing authority. Raw counters remain unchanged. The main sensor's `availability` attribute separates missing lights, authority groups, blocked lights and delivery failures. See the [Spanish guide](docs/disponibilidad.md).
