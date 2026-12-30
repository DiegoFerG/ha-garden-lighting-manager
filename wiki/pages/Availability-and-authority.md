# Availability and authority

> Documentation for stable GLM [v0.19.0](https://github.com/DiegoFerG/ha-garden-lighting-manager/releases/tag/v0.19.0). For other versions, check the release notes.

**English** · [Español](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki/Availability-and-authority-es) · [Documentation index](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki/Home)

## Installation and resources

After installing GLM from Marketplace, restart Home Assistant and reload each browser or app. GLM updates the `v` parameter of existing modules in UI-managed Resources. It preserves other parameters and warns if it finds duplicates. Review duplicate entries before deleting any.

For a new installation, add the JavaScript module only if you intend to use the cards. With YAML resources, use `/garden_lighting_manager/glm-actions.js?v=0.19.0` and reload the resources. If synchronization fails, review the log and edit the existing resource without duplicating it.

## Lights and styles

In Lights, select the entity, choose +, select the profile and save. The new light is not authorized for real control. Dimming and transition options depend on the capabilities reported by Home Assistant. Collapsible sections retain their values.

In Profiles, enable **Inherit default icons and colors** in each alternative schedule you want to link. Scenes with the same identifier are linked automatically. Under **Icon and color**, select another scene or choose **Custom** to restore the local style. If the source is removed, a warning is displayed and the local style is retained until the same ID is restored or a different scene is selected. Schedule, intensity and transition are configured independently.

The editor initially displays HEX. For RGB or HSL, enter three comma-separated values. You can also select the swatch to open the device palette, whose format depends on the browser.

## Alerts

In **Lights → Confirmation and alerts → Alert grace period (s)**, select an integer between 0 and 300 seconds and save. The initial value of 0 retains immediate alerts. With a 3 s delay, a half-second interruption remains in the panel's recent log without producing a persistent notification or appearing in the alert summary. Detailed diagnostics and permissions change from the first detection. The log is temporary and retains the latest 150 events per installation.

Each light and each combination of authority entity and required state has its own grace period. The engine schedules a review when it expires, even when no entity changes. If unavailability persists, the installation notification is updated when persistent alerts are active and the light is under real control. The cause is removed when it recovers. A new interruption starts a new grace period. Normal off is an available state.

## Interpreting the data

The issue counter continues to count lights that require review, as well as calendar and engine-health problems. It can show three even if communication fails with only one light. The main sensor's `availability` attribute and the error sensor attributes provide a breakdown.

- `authorities` groups unmet requirements by entity and required value. It includes the observed value, lights, type and alert delay.
- `blocked` lists lights blocked by authority. `unavailable` lists lights with no valid reading. Both lists may overlap.
- `pending` lists lights awaiting an alert. Authority groups use a field with the same name.
- `delivery_failures` identifies command errors or missing confirmation. These appear without a grace period.

An absent, unknown or unavailable authority blocks control immediately. The derived states “Unavailable” and “Unknown” are also recognized. When a value different from the required value has no alias, the card displays “Control blocked”. Only an explicitly identified external state is presented as a known handover. The issue counter remains the previous technical indicator.

## Identifying an external controller

1. In **Lights**, expand a light and open **External control and fallback**. Check the authority entity and the permitted state. If they are already configured, retain them. If the light operates without an external controller, leave the entity blank.
2. In **Lights → External controllers**, locate the entity and allowed state. Lights with the same pair share an editor. Choose **＋ External state**.
3. Enter the exact value reported by Home Assistant during handover, respecting case and spaces. Enter the display name and save. For example, with `on` as the permitted state, a binary input may identify `off` as “Backup”. Assign names only to values whose meaning is known.
4. If there are multiple controllers, add a different state for each controller. An alias without associated lights is marked “Unused” and can be removed. Removing the alias preserves the condition and blocking.

Aliases are optional. Duplicate values for the same condition, unknown states and the allowed state are rejected. Upgrading retains existing permissions without automatically creating aliases.

In the main sensor, each group in `availability.authorities` includes `kind` and `alias`. Types are `external` for identified handovers, `blocked` for unexpected values and `unknown` for unavailable signals. Cards count only the selected members. GLM's global mode is displayed separately from effective authority. During a valid handover, a missing light reading or failed delivery still appears as an issue.

## Choosing an authority condition

Use shared authority when you want to suspend all commands on loss of global confirmation. If three lights require the same sensor state and that sensor becomes unavailable, you will see one unknown authority and three blocked lights. If one light's reading is also missing, it appears separately.

Use individual authority only if the installation supports independent control. For example, if S2 in each dimmer reliably identifies who controls that light and S2 off means local Home Assistant control, configure the individual S2 entity with the required `off` state. Keep the global sensor on the dashboard for monitoring discrepancies. Test first in Observation. GLM retains existing conditions on update and never substitutes one signal for another.
