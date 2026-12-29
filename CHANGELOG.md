# Changelog

## 0.20.0-rc.1

First release candidate. Same runtime and frontend as beta.6. Includes physical input bindings, lux gating, decision history, configuration review, individual permissions, energy monitoring and consumption alerts. [Validation and rollback](docs/rc1-020.md).

## 0.20.0-beta.6

Share one delivery wait budget across lights, allow confirmation after slow replies, and scope profile change warnings to affected lights. Preserve incident continuity on mute, clear stale readings on pause, timestamp energy summaries and improve forced-color selectors. [Regression guide](docs/beta6-020.md).

## 0.20.0-beta.5

Optional energy monitoring, shared-source accounting, period comparisons, daily charts, CSV, Lovelace energy card, cumulative kWh sensor and per-light consumption alerts with learned brightness references (#37, #38). [Setup and test guide](docs/beta5-020.md).

## 0.20.0-beta.4 (development)

Individual live authorization with a revalidated preview, global action exclusions, grouped change review, theme-aware menus and bounded service calls (#39, #41, #42). [Test guide](docs/beta4-020.md).

## 0.20.0-beta.3

Persistent decision history, per-light explanations, configuration warnings, filtered change review, recovery drafts and read-only overview and scene catalog sensors (#31, #33, #34, #35, #40). [Test guide and API v1](docs/beta3-020.md).

## 0.20.0-beta.2 (development)

Grouped physical inputs, passive gesture detection, duplicate warnings and optional lux hysteresis with dwell time and sensor-loss policies (#32, #36). [Test guide](docs/beta2-020.md).

## 0.20.0-beta.1 (development)

Optional physical input bindings and run_input service, gesture and switch handling, lux gating, timed and forced manual interventions, and diagnostic feedback (#4, #16). [Test guide](docs/beta1-020.md).

## 0.19.0

Stable release of the validated beta.6 with unchanged runtime and frontend. Includes scene forecasts, timeline and ultra-compact cards, clearer scheduling and diagnostics, resource synchronization and effective control for mixed installations. See the six beta entries below for details.

## 0.19.0-beta.6

- #14. Show effective control counts in the panel and filtered dashboard summary. Verify live handover and recovery in all four layouts.
- #15. List linked lights per controller and required state. Treat missing authority consistently in readiness, command gating and availability, including localized unavailable states.
- [Spanish test guide](docs/beta6.md).

## 0.19.0-beta.5

- #25, #28, #30. Keep date, filters and close controls visible in the scene calendar. Add week navigation, program names in day headings and theme-aware dropdowns. Show calendar warnings only for unavailable lookups, with the calendar and date.
- #27. Group matching schedules in the timeline and weekly preview while preserving per-light levels, including zero.
- #29. Collapse combined conditions by default, summarize them in plain language and retain section state during edits. Clarify schedule decisions in diagnostics.
- [Spanish test guide](docs/beta5.md).

## 0.19.0-beta.4

- #9, #19, #25. Add a 12/24/48-hour timeline card, schedule explanations, a seven-day preview and an optional read-only calendar.
- #12, #22. Add calendar title matching modes and simplify nested condition editing.
- #23, #24. Improve validation feedback and normalize single-digit hours.
- #20. Export date-filtered diagnostics with aliases and Recorder coverage information for administrators.
- #26. Add Ultra compact as a fourth lights layout with responsive columns.
- See the [Spanish beta guide](docs/beta4.md).

## 0.19.0-beta.3

- #21. Synchronize existing storage-mode Lovelace modules at startup using the installed manifest version. YAML users must update the resource manually.
- #13. Edit colors in HEX by default with RGB, HSL and native palette options.
- #17. Simplify the light editor, grouping advanced settings and respecting supported features. New lights remain unauthorized.
- #18. Opt in to linked default scene icons and colors per alternative schedule. Local overrides and scheduling stay independent.

## 0.19.0-beta.2

- Restart Home Assistant and refresh the dashboard module with `?v=0.19.0-beta.2`. See [beta.1 field validation](docs/pruebas-019-beta1.md).

- #14: distinguish GLM mode from effective control, simplify list, grid and compact indicators, and count only selected lights in each authority group.
- #15: name known external states per guard and required value in Lights. Unmapped mismatches now report blocked control. Aliases never authorize commands. See [the configuration guide](docs/disponibilidad.md).

## 0.19.0-beta.1

- Restart Home Assistant and refresh the existing dashboard module with `?v=0.19.0-beta.1`.

- #10: configurable unavailability alert grace period, independent deadlines and recovery duration in the recent log. Default is zero seconds.
- #11: group unmet authority requirements by entity and required state across diagnostics, sensors and dashboard cards. Preserve existing counters and immediate control gates.

## 0.18.0

- Stable release of RC.1 with the same lighting logic. Includes customizable actions, scene icons and colors, visual card editors, summary, lights, diagnostics and next change cards.
- Field validation covered control handover, restart recovery and an extended night across midnight. Brief connectivity losses can temporarily affect diagnostics for all lights sharing an authority sensor (#10, #11).
- Restart Home Assistant and update the existing JavaScript module to `/garden_lighting_manager/glm-actions.js?v=0.18.0`. Reload each client. See [the dashboard guide](docs/tarjetas-glm.md).

## 0.18.0-rc.1

- First release candidate for 0.18. No functional changes from beta 8. Updated versions, installation guidance and validation notes for #8.
- Includes the summary, next change, lights and diagnostics cards alongside quick actions. Existing dashboards and lighting rules are preserved.
- Restart Home Assistant, then update the existing module to `/garden_lighting_manager/glm-actions.js?v=0.18.0-rc.1` and reload each client. See [the dashboard guide](docs/tarjetas-glm.md).

## 0.18.0-beta.8

- #8: Add grid and compact light views, per-light names and icons, brightness gauges, summary power coverage, scene and action icons and countdowns. Existing cards keep list view. Refresh the existing resource with `?v=0.18.0-beta.8`.

## 0.18.0-beta.7

- #8: Add summary, next change, lights and diagnostics cards, visual editors and area filters. Restart HA and refresh the existing glm-actions.js resource with `?v=0.18.0-beta.7-1`.

## 0.18.0-beta.6

- #7: Keep action card settings separate from the layout property assigned by Home Assistant. Preserve icon sizes and columns in preview, after state changes and on reconnect. Update the existing resource query to `?v=0.18.0-beta.6` and reload once.

## 0.18.0-beta.5

- #7: Bound icon dimensions and preserve dashboard columns when the browser temporarily loses card styles. Reapply layout on reconnection. Update the existing resource query to `?v=0.18.0-beta.5` and reload once. No lighting control changes.

## 0.18.0-beta.4

- #6: Access hidden actions temporarily, cancel hidden sessions from Overview and run saved actions directly from the editor.
- #7: Visual Lovelace editor, instance selector, per-card sizing and optional active tint. Update the existing resource query to `?v=0.18.0-beta.4` and reload. Existing card YAML remains valid.

## 0.18.0-beta.3

- Show configured icons and colors in collapsed action and scene headers. Preview changes immediately, including clearing the icon and restoring theme colors. No changes to lighting control.

## 0.18.0-beta.2

- #1: Action icons, optional colors, visibility and display order. Stable switch IDs and optional dynamic Lovelace card scoped by entry.
- #2: Current and next scene icons and colors per light. Existing configuration uses theme defaults. No change to scheduling or priority.

## 0.18.0-beta.1

- Show hours only for countdowns of one hour or more in the GLM panel and the optional Lovelace example in `extras/lovelace/acciones.yaml`. No changes to session duration or light control.

## 0.17.0

This cumulative preview includes the following milestones.

- 0.13 · Confirm HA brightness, bound retries with exponential backoff and report per-light outcomes.
- 0.14 · Add admin actions for individual lights, zones, groups and explicit retry. Expose identifiers on the summary sensor.
- 0.15 · Allow administrators to hide the sidebar entry while retaining direct links.
- 0.16 · Consolidate persistent notifications by installation and clear resolved incidents.
- 0.17 · Exercise restart, authority, connectivity, failed output and recovery paths in simulation. Document the single-light field trial. Physical validation remains pending.

## 0.12.4

Show the unsaved changes notice with the bottom controls, above the buttons on mobile.

## 0.12.3

Center section shortcuts with icons on Overview only. Show Save and Discard in a persistent bottom bar only while edits are pending.

## 0.12.2

Remove Overview from tabs and the overflow menu. Keep it as the initial view and return destination for the back arrow.

## 0.12.1

Use the full-width Home Assistant top app bar and sidebar menu component. Keep section navigation and scroll restoration. Fall back to a compact layout when HA has not loaded its toolbar yet.

## 0.12.0

Add persistent per-installation modes, per-light readiness checks, engine monitoring and Home Assistant entities for external dashboards. Preserve existing live installations. Inhibition stops new commands while calculations continue.

## 0.11.6

Use a fixed Home Assistant-style toolbar with a section title, sidebar toggle on Overview, back arrow on subpages and a three-dot navigation menu. Keep the tab bar on wide screens.

## 0.11.5

Open the Home Assistant sidebar from the fixed GLM header on mobile and when the sidebar is hidden.

## 0.11.4

Use Home Assistant theme colors for panel navigation, actions, brightness bars, inputs, toggles, warning banners and backups. Follow light and dark mode for native controls.

## 0.11.3

Keep the title and tabs outside the scrolling content area when Home Assistant embeds the panel in an auto-height container. Maintain the same scroll viewport during live updates.

## 0.11.2

Keep the panel title and navigation visible during scrolling. Replace live content in one step to preserve scroll position and open diagnostic sections when Overview and Diagnostics refresh.

## 0.11.1

Refresh diagnostics every five seconds while preserving open sections and scroll position. Pause polling for unsaved edits.

## 0.11.0

Responsive panel layout, compact action controls and collapsible light and diagnostic details. Search light names and entity IDs alongside zone and group filters. Scene brightness and fade fields distinguish inherited values from explicit zeroes. Assignment headers stay visible when scrolling. No configuration migration or lighting engine changes.

## 0.10.0

Combine weekday, date and calendar conditions in nested groups. Added next-day work exclusions, three-valued calendar checks and an extended-night preset. Existing profiles keep their original schedules until edited. Tested locally with simulated services.

## 0.9.0

Combined preview for milestones 8 and 9. Added date ranges, yearly recurrence, calendar events and eves with exception priorities, per-scene and per-light fades, calendar error warnings and requested fade diagnostics. Existing weekly schedules and light defaults remain valid. Tested locally with simulated services.

## 0.7.0

Search entities by name and ID, preview draft conditions with the runtime evaluator, read trigger summaries and inspect the last automatic decision per action. No storage migration.

## 0.6.0

Independent zones and groups, overview filters, dynamic action targets and one-time bulk profile assignment. Previous configurations work without membership changes.

## 0.5.0

Weekly schedules per profile with independent scenes and per-light levels, weekday conflict checks and explicit next-day times. Existing rules remain the default. The dashboard shows the active schedule and upcoming scene brightness.

## 0.4.0

Ambient, Temporary and Event actions, nested automatic activation conditions, sensor delays and optional timer restart. Existing arrival and special keys remain stable.

## 0.3.3

Manage only configured effect blocks. Add global or per-light rules on demand, retaining existing settings.

## 0.3.2

Collapsed effect summaries. New and copied effects open at the top with their name selected until edited. Saved order is unchanged.

## 0.3.1

Expandable schedule rows, explicit participation choices, compact diagnostics and grouped fallback settings.

## 0.3.0

Responsive overview with observation and live indicators, actual and target brightness, active inhibition reasons, bounded HH:MM:SS timers, entity suggestions and optional triggers. Existing configuration and deadlines are preserved.

## 0.2.2 · Preview

- Added local brand asset, stricter output ownership and stale decision checks.
- Preserve the base level when suspending schedules. Refuse remote dimmer commands until the local sequence is readable.

## 0.2.1 · Preview

- Assignment matrix, per-light effect suppression, state triggers, diagnostics and configuration download.
- Optional standalone dimmer bridge with local sequence reconciliation and a fallback arrival deadline. Experimental, requires a physical bench test.
- Regression tests for restoration, duplicate ownership, bridge and session triggers. English and Spanish guides.

## 0.2.0 · Preview

- Dynamic profiles, solar schedules, sessions, guards and admin panel. Real commands require per-light opt-in.
- Added engine, adapter and DOM tests and workflow definitions.

## 0.1.0

- Initial read-only light counter and configuration flow.
