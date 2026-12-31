# Global Lighting Manager · GLM

Physical input gestures and lux conditions, individual control permissions, configuration review and recovery, decision history, public sensors and optional energy monitoring. Enable energy monitoring in GLM to use `custom:glm-energy`.

**English** · [Español](README.es.md) · [Documentation index](docs/en/index.md) · [Roadmap to 1.0](ROADMAP.md) · [Contributing](CONTRIBUTING.md) · [MIT](LICENSE)

[Wiki](https://github.com/DiegoFerG/ha-global-lighting-manager/wiki) · [Community](https://github.com/DiegoFerG/ha-global-lighting-manager/discussions) · [Report a bug or suggest a feature](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/new/choose) · [Changelog](CHANGELOG.md) · [Releases](https://github.com/DiegoFerG/ha-global-lighting-manager/releases) · [Security](SECURITY.md) · [Code of conduct](CODE_OF_CONDUCT.md)

[Actions and activation conditions](docs/en/actions.md)

A custom Home Assistant integration for solar and time-based profiles, ambient lighting and temporary actions. Lights are managed independently through `light` entities or explicitly selected `switch` relays. No specific brand or additional server is required.

**Development branch: 0.21.0-beta.11 (prerelease candidate).** Latest public stable: 0.20.0. On this branch, follow the [bilingual 0.21 validation guide](docs/validation-021.md). English is the default language; Spanish follows the current Home Assistant frontend language. The first proposed default Marketplace catalog entry is a fully bilingual, validated stable 0.21.0.

**0.20.0 · Garden stable release (historical).** Start in observation mode. The panel displays targets and lets you test sessions without sending commands. Local automated tests use simulated devices. Field tests covered three lights, an HA restart, control handover and an extended night selected by a calendar.

In **Lights → Confirmation and alerts**, configure the delay, retries and notifications. Consult the [external dashboard and testing guide](docs/en/setup.md#control-from-another-dashboard) before activating Control.

In **Overview** and **Diagnostics**, select Observation, Control or Inhibited. Control requires individual light permissions and can send commands immediately. When upgrading, installations with previously authorized lights retain control. External backup control is optional. For integrations with other dashboards, see the mode selector and sensors in the [user guide](docs/en/setup.md).

In **Lights**, search by name or entity and combine zones and groups. Choose **Show all** to clear filters. Expand a light to edit it. In **Profiles**, inherited values show their origin. An explicit zero switches the light off or makes a brightness transition immediate. **Assignments** keeps the names visible while scrolling. Expand each light and the recent log in **Diagnostics**.

In **Actions**, choose **Find** to select an entity by name or ID. The open action editor displays the current state and evaluates draft conditions every second without executing the action. For temporary actions, the trigger must transition to the specified state while the conditions are met. **Diagnostics** refreshes every five seconds unless there are unsaved changes. It shows the last recorded automatic outcome per action since the integration loaded. Results remain in memory and are discarded when an action is edited. An active session can be inhibited for an individual light.

<a name="condiciones-combinadas"></a>

## Combined conditions

In **Profiles → Apply by → Combined conditions**, combine weekdays, dates, date ranges and calendars in nested groups. **AND** requires all rules, **OR** accepts any, and **NOT** requires none to match. Calendar conditions can filter the title, check the following day and require the absence of matching events. An inaccessible calendar produces an unknown result, even if the condition is negated. A schedule is selected only when the overall result is true.

<a name="noche-prolongada"></a>

### Extended night

1. Edit the existing Friday and Saturday schedule. Switch to Combined conditions and choose **Preset · Extended night**. Retain its scenes, including the early-morning scene with **Next day**.
2. Select the holiday calendar in the first calendar row, and each person's work calendar in the other two. If the calendar is shared, use different title filters. Each shift must be recorded as an event on its work date. Every day occupied by an event counts.
3. Disable any independent eve schedule that would extend the night on its own. Make sure the default schedule contains the normal cutoff, then save.

For example, the normal cutoff is 00:15 and the extended cutoff is 02:00. On Friday, Saturday or the eve of a holiday, lighting is extended only if both work calendars are free the following day. If either person is working, the applicable remaining enabled schedule is used. Higher-priority exceptions may take precedence. After midnight, the reference date is still the day on which the lighting cycle began.

<a name="festivos-vísperas-y-vacaciones"></a>

## Holidays, eves and vacations

In **Profiles**, duplicate a schedule to retain its scenes. Choose an option under **Apply by**.

- **Weekdays** retains the regular weekly distribution.
- **Date or period** supports a single day, an inclusive interval and annual repetition by month and day. Leave the end blank for one day. Annual ranges can cross from December into January.
- **Home Assistant calendar** uses each local day occupied by an event. Filter by part of its title, ignoring case. **Apply the eve** shifts each event date back one day. Use a holiday calendar or a specific filter to avoid changing lighting for unrelated appointments.

For example, duplicate Weekend, select the holiday calendar and enable the eve. If Wednesday is a holiday, Tuesday's lighting cycle can end Wednesday at 02:00 using **Next day**. Exceptions replace the entire schedule for the cycle. The exception with the highest priority (1–100) wins; ties use the first in the list. This priority is independent of action priorities.

GLM calls `calendar.get_events` every 15 minutes and when the entity changes. Dates and titles are kept only in memory. If the request fails, the panel warns, skips that calendar and retries after one minute. Other exceptions and the regular weekly schedule remain available.

<a name="transiciones-por-escena"></a>

## Per-scene transitions

Each scene supports a transition of 0–300 seconds. The per-light transition takes precedence, followed by the scene transition and the value in **Lights**. Leave the field blank to inherit. Zero requests an immediate change. Actions retain their own transitions. **Diagnostics** shows the requested duration; execution depends on the device.

Before upgrading, export your configuration from **Backups**. When downgrading, restore the matching backup. Older versions do not recognize newer exception criteria.

<a name="instalación"></a>

## Installation

> **Migrating from Garden?** Global uses a new Home Assistant domain. Do not update in place. Follow the [Garden → Global migration guide](docs/en/migration-global.md) before uninstalling Garden or installing the prerelease.

1. In Home Assistant 2026.11 or later, open **Settings → Marketplace → Custom repositories** and add `https://github.com/DiegoFerG/ha-global-lighting-manager` as an **Integration**. Download Global Lighting Manager. GLM is not yet listed in the default catalog. On older Home Assistant versions using HACS, follow the equivalent procedure in HACS. [Open in Marketplace or HACS](https://my.home-assistant.io/redirect/hacs_repository/?owner=DiegoFerG&repository=ha-global-lighting-manager&category=integration).
2. Manual alternative without Marketplace or HACS: copy only the [custom_components/global_lighting_manager](custom_components/global_lighting_manager) directory into `/config/custom_components/` and check that `/config/custom_components/global_lighting_manager/manifest.json` exists.
3. Restart Home Assistant. Under **Settings → Devices & services → Add integration**, search for Global Lighting Manager. Choose a name and a selection of lights.
4. Open **GLM** in the sidebar with an administrator account. Reload the browser if the session was already open. Check the states in observation mode.
5. Before activating Control, review each light's write permissions, dimmer limits and existing automations that control it. See the [commissioning and rollback procedure](docs/en/setup.md#commissioning).

When upgrading from 0.1.0, the entry is retained and the original lights start in observation mode. External programs are not migrated automatically.

<a name="ejemplo-rápido"></a>

## Quick example

1. In **Profiles**, review the example Access profile. Adjust times and brightness levels as needed.
2. Under **Actions**, create an action called “Movie by the pool” with priority 60, a duration of 180 minutes and all lights at 5%.
3. Under **Assignments**, set one light to 0% to switch it off and another to 10%. In Arrival, set the second light to 75% and exclude the first with −1.
4. Save and open **Overview**. Start the movie action, then Arrival. The second target changes from 10% to 75%. Cancel Arrival and check that it returns to 10%. When the movie action ends, the current profile is recalculated.
5. For Android Auto, select the Arrival switch in the Companion app favorites. Its name depends on the GLM entry.

<a name="zonas-y-grupos"></a>

## Zones and groups

Under **Zones and groups**, create location-based zones and function-based groups. Select each set's members and save. A light may belong to multiple zones and groups. These classifications only organize lights within GLM; they do not change wiring, controllers or command permissions.

- Expand physical zones in the alphabetic tree. Use **New subzone** or select a parent in the zone editor. A parent automatically includes all descendant lights, counted once even if they are shared.
- In a functional group, select **Whole zones** and any additional individual lights. Membership follows subsequent changes to linked zones and includes descendants. A referenced zone cannot be removed until the group link is removed.
- In **Overview**, filter the cards without changing actions. Clear the filters to see all lights.
- Under **Actions → Targets → Zones and groups**, choose one or more zones or groups. A light must match at least one selection in each selected category. For example, Pool and Group 2 includes only the members of Group 2 in the pool zone. A light that matches more than once is processed only once.
- Saving membership changes also recalculates running actions. Individual settings are retained and only apply within the selection. Returning to individual or global targeting restores the reach of all saved settings. Unlink actions before deleting a zone or group.
- **Apply profile** copies the assignment to the currently selected lights. Review the list and choose **Save**. Each light retains a single profile even if it belongs to several groups. Its schedule and control permissions do not change.
- Export a backup before updating. Previous configurations are supported without automatically creating groups. Restore the matching configuration when downgrading.

<a name="programaciones-semanales"></a>

## Weekly schedules

In **Profiles**, the default schedule retains existing scenes. Choose **New schedule** to start with an independent copy, or duplicate a variant. Name it, select weekdays and adjust the scenes. Each day can belong to one enabled variant per profile. Disabling a variant returns unassigned days to the default schedule.

To switch off at 00:15 except on Friday and Saturday nights, keep the default cutoff at 00:15 and choose **Next day**. Create a Friday/Saturday variant with a cutoff at **02:00 the following day**. Save and check the next change in **Overview**. Saturday night's cycle therefore ends on Sunday at 02:00.

Fixed times use Home Assistant's time zone. Automatic ordering retains the previous midnight inference. To avoid ambiguity, identify the day explicitly and order scenes by execution time. During the spring daylight-saving transition in Madrid, the nonexistent 02:00 runs at 03:00. In autumn, the first occurrence of 02:00 is used.

<a name="alcance"></a>

## Features and scope

- Dynamic collections of scenes and effects, individual or global assignments, exceptions, priorities and selective blocking.
- Fixed time, sunrise, sunset and solar elevation crossings in both directions. The calendar uses Home Assistant's configured location and time zone.
- Manual actions, state triggers and a service for HA automations. Persistent settings and expiration times.
- Administrative panel, diagnostic sensor, switches per effect, control conditional on an authority entity and an [optional adapter for a standalone Shelly dimmer](docs/en/shelly-backup.md).

The GLM panel is intended for administrators. Effect switches can be used from other HA dashboards according to each user's permissions. Never publish exports of your installation or secrets.

<a name="acciones-rápidas-dinámicas-y-escenas"></a>

## Dynamic quick actions and scene icons

In **Actions → Edit**, customize the name, MDI icon, color, display order (0–9999, lower first) and visibility. At equal display order the configuration sequence is retained. Hiding an action preserves its switch, sessions and triggers. Action priority is independent. In **Profiles**, each scene supports an icon and color. **Use theme** removes the custom color.

To test a quick-action card in parallel, keep the previous cards. After updating and restarting Home Assistant, register the dashboard resource as a **JavaScript module** once if it is missing:

`/global_lighting_manager/glm-actions.js?v=0.21.0-beta.11`

In Developer tools → States, copy the `entry_id` attribute from a GLM switch. Add one manual card per installation.

```yaml
type: custom:glm-actions
entry_id: "YOUR_ENTRY_ID"
```

The card discovers switches with `glm_action` and displays the enabled, available and visible actions for that installation. It uses `action_name`, `icon`, `icon_color`, `display_order`, `display_index`, `quick_visible`, `action_kind` and `end` (Unix seconds). Tapping executes or cancels an action, including 30-second tests of event actions. In Control mode, this can operate real lights.

The sensor's `decisions` attribute includes `scene_icon`, `scene_icon_color`, `next_icon` and `next_icon_color` for each light. Empty or null values indicate default appearance. The `upcoming` format is retained.

<a name="acciones-ocultas-y-editor-visual"></a>

### Hidden actions and visual editor

From Overview choose **All actions** to access enabled actions temporarily. **Quick only** restores the usual view. A hidden action that is active appears separately until it is cancelled or expires. In **Actions**, a crossed-out eye identifies hidden actions. The collapsed row lets you activate, test for 30 seconds or cancel an action. Save or discard pending edits before executing. In Control mode, these buttons can operate lights.

After updating, restart Home Assistant. GLM updates the existing UI-managed resource. If you use YAML, change the suffix to `?v=0.21.0-beta.11`. Reload the browser. Keep the existing card YAML and open its visual editor, or search for **GLM · Global Lighting Manager** in the card picker. Select an installation by name. If names are duplicated, check the ID shown next to the name.

Each card retains its own layout. **Reset layout** preserves the installation and dashboard grid options. Height is a minimum so long names can fit. If text sizes are omitted, theme defaults apply. Example layout with the active-action background in the theme's primary color:

```yaml
type: custom:glm-actions
entry_id: "YOUR_ENTRY_ID"
columns: 2
button_height: 110
icon_size: 36
name_size: 16
status_size: 13
active_background: true
```

<a name="tarjetas-de-lovelace"></a>

## Lovelace cards

[Guide to summary, next change, lights, diagnostics and timeline](docs/en/lovelace-cards.md). These six cards share the same resource as Quick actions. To refresh cached resources, use `?v=0.21.0-beta.11`.

[Updating and validating the stable release](docs/en/lovelace-cards.md#updating-to-the-stable-release).

<a name="disponibilidad-y-autoridad"></a>

## Availability and authority

Under **Lights → Confirmation and alerts**, the alert grace period controls the wait for unavailability warnings. Blocking remains immediate. Consult the [availability and authority guide](docs/en/availability.md) to interpret groups, sensors and logs.

## Advanced notes

- Administrators can use `global_lighting_manager.set_light`, `global_lighting_manager.retry_light` and `global_lighting_manager.set_panel_visible`. Direct access at `/global-lighting` remains available when the sidebar entry is hidden. External dashboards can use the Mode selector (`observe`, `control`, `inhibited`), Healthy, Ready, Last cycle, Cycle duration and Errors.
- The example Access profile uses sunrise, sunset, a descending −6° solar crossing, 23:15 and 00:15. Priority ties use the latest start and then the ID; authorization and blocking still apply. Blank targets inherit the selection, −1 excludes a light and 0 explicitly switches it off. Arrival may temporarily suspend an earlier manual off; restart options depend on the action. Cancelling recalculates each participating light independently.
- Effect switches expose `entry_id` and `effect` for the administrative action `global_lighting_manager.set_effect`, which accepts the boolean `active`. Optional state triggers respond to transitions, not initial unknown or unavailable values. Use HA automations for advanced conditions. A blank authority condition permits control when real commands have been authorized; a configured guard must match exactly. Stop active actions before changing controllers.
- Imports initially disable writes; disable Control before uninstalling. HA itself provides no physical failover. The Shelly example is optional, experimental and for standalone dimmers. Never replace an existing PLC arbitration script. Keep device credentials only in local secrets.
- Quick-action card layout options include `columns` (1–6), `button_height` (minimum, 64–300 px), `icon_size` (16–96 px), `name_size` (10–36 px), `status_size` (10–32 px) and `active_background` (boolean). The lights card offers list, grid, compact and ultra-compact layouts. A partial power reading covers only meters reporting data.
- The alert grace period supports 0–300 seconds (default 0) and delays consolidated unavailability alerts only. Raw counters and immediate blocking on loss of authority remain unchanged. The sensor's `availability` attribute distinguishes missing lights, authority groups, blocked lights and delivery failures.
