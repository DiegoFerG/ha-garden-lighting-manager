# Usage and commissioning

> Documentation for stable GLM [v0.19.0](https://github.com/DiegoFerG/ha-garden-lighting-manager/releases/tag/v0.19.0). For other versions, check the release notes.

**English** · [Español](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki/Setup-and-commissioning-es) · [Documentation index](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki/Home)

[Actions and activation conditions](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki/Actions)

## Initial setup

Use one GLM entry for the set of lights that needs to share ambient actions. Initial setup requires at least one existing light. You can add or remove lights from the panel. The summary sensor counts lights that are on and publishes decisions in the `decisions` attribute. Lights with unknown states are excluded from the count. If there are no valid observations, the count is unknown.

**Overview** displays the expected result, reported brightness, its source and the next profile transition. **Diagnostics** links to each light's history and shows the latest 150 changes to targets, authority or source in memory. Use the native device entities for consumption, temperature and signal readings. HA history depends on the local Recorder configuration.

## Profiles

Order scenes as a cycle. In Access, the sequence is sunrise, sunset, a descending elevation crossing, night and cutoff after midnight. At each fixed time, preceding solar events that would have occurred too late are discarded. Do not duplicate fixed times. Sunrise and sunset values are offsets in minutes. Elevation thresholds are in degrees. If no crossing occurs on that date, the event is skipped. Schedules are calculated with Astral. Actual atmospheric conditions may vary.

Each rule supports per-light brightness exceptions. Zero always switches off. Positive values are constrained to the configured minimum and maximum. Avoid intermediate targets for lights that only support on/off. The Manual profile or disabling the schedule retains the base state and allows effects. Disabling **Send real commands** puts the manager in observation mode without changing the existing output.

## Ambient and special actions

An ambient action remains active until cancelled or expired. A zero duration indicates an indefinite session, except Arrival, which requires a positive duration. Durations are set on activation; editing the definition does not extend an existing session. Disabling or deleting the effect removes its session. Removed switches may remain unavailable in the HA entity registry. Cancel effects before changing participating lights if you want to avoid live changes.

All lights includes lights added in the future. If disabled, only lights with an explicit value participate. In the Assignments matrix, blank inherits the function's selection and brightness, −1 excludes a light and 0 forces it off. Blocking exceptions can, for example, inhibit Arrival by the pool only while the movie action is running.

In **Actions**, open the ambient action that should take precedence and choose **Blocks → + Add block**. Choose the ambient action to inhibit, then select all shared lights or a specific light. Additional lights can be selected in the rule. The global block retains the individual selection in case you disable it again. **Remove block** clears both options. Save the changes.

Effects are resolved by priority from 1 to 79, start time and ID. Blocks are applied per light among participating effects. Avoid reciprocal blocks. A manual command takes precedence over normal ambient actions until it expires. Arrival can suspend it. Turning a light off manually during Arrival excludes that light from the boost without interrupting the others. Auto removes the individual override and allows the current ambient actions to be resolved. Manual off expires at sunrise. Manual on expires at the next fixed cutoff to zero or at sunrise. With the optional adapter, operating the local switch also creates a manual command.

The optional trigger compares the exact internal state, for example `binary_sensor.example` and `on`. Only a known transition counts. Leaving that state can cancel the action if configured. For other conditions, use the switches or this action in an HA automation, with the identifiers from the switch's attributes.

```yaml
action: garden_lighting_manager.set_effect
data:
  entry_id: REPLACE_ME
  effect: arrival
  active: true
```

Use `active: false` to cancel. A repeated ON does not restart the countdown under the behavior described in this guide; see the [actions guide](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki/Actions) for the configurable restart option. Expirations are absolute. Expired sessions are discarded on restart. An active session may be reapplied after authority is recovered.

## Backups and changes

Download the configuration before editing. A backup contains assignments and private identifiers, but not operational sessions. Paste the JSON in Backups and preview to load a draft with all real-control permissions unchecked. Review and save. Before deleting a profile in use, reassign its lights. If another tab saved first, discard the draft and read the data again. HA Store saves the configuration and operational state. Removing the integration entry deletes its saved data.

## Global mode and external dashboards

Each installation retains its mode across restarts. New installations start in Observation. When upgrading from a version without a mode selector, Control is retained if any light already had real permission. External backup control is optional.

- **Observation** (`observe`) calculates targets and simulates actions.
- **Control** (`control`) sends commands only to authorized lights. To add permissions, switch to Observation or Inhibited first. Activating Control rechecks the lights and removes simulated overrides that had no physical contact.
- **Inhibited** (`inhibited`) suspends new commands and retains calculations and timers. A command already sent may finish. Inhibiting does not switch lights off or transfer control to a backup.

On another dashboard, add the **GLM … Mode** selector and the sensors for the same installation using HA's entity picker. Use the IDs assigned to your installation. The selector can activate Control without GLM's visual confirmation. Restrict access to trusted users.

**Healthy** indicates that the last cycle finished correctly within the last 90 seconds. Supervision checks the engine every 10 seconds while HA is running. It is not a substitute for independent supervision if HA goes down. **Last cycle** and **Cycle duration** show the time and duration in milliseconds, respectively. **Errors** counts lights with issues, failed calendars and one additional point if the engine is unhealthy.

**Ready** indicates whether the conditions for entering Control are met. It requires a healthy engine, at least one authorized light, every authorized light ready, and no active session. It is normal for it to be off during an action. Check per-light reasons in Diagnostics and manually review external automations. GLM cannot guarantee that another system will not write to the same light.

## Real control and rollback

1. Test in observation mode and compare the schedule with the existing installation. Buttons simulate target changes without changing actual brightness. Cancel all sessions before enabling a light.
2. If the device has an external controller, configure the authority entity and the exact state that grants HA permission. Without a configured entity, no external blocking is applied. Unknown, unavailable or differing states block commands. Do not use an authority sensor that indicates HA has control while backup information is missing.
3. Remove that light from the write actions of previous automations before enabling it in GLM. Retain physical interlocks and independent communications supervision. Changing a profile does not alter the backup mechanism.
4. In Observation, authorize one test light, save and review Diagnostics. Activating Control may send commands immediately. Observe manual control, Auto, scene changes, night schedules, Arrival, cancellation, authority loss and recovery. A direct change made using the native light card may be corrected on the next recalculation. Use GLM controls for persistent overrides.
5. To roll back, select Inhibited, end sessions, review the physical state, uncheck real control and save before restoring the previous automation. Do not remove the integration with an active session. A component failure alone does not guarantee that another controller detects the outage.

## Control from another dashboard

The GLM summary sensor publishes `entry_id`, identifier maps `zones` and `groups`, the mode and per-light decisions in `decisions`. Replace the example identifiers. GLM actions require administrator permissions. For effects, use existing switches or `set_effect`. The Mode selector changes the global mode.

Example of a button to open the configuration from the Garden dashboard.

```yaml
type: button
name: Configure lighting
icon: mdi:cog
tap_action:
  action: navigate
  navigation_path: /garden-lighting
```

To open a section directly, append `?section=lights`, `collections`, `profiles`, `matrix`, `log`, `effects` or `backup` as the section value. For example, `/garden-lighting?section=log` opens Diagnostics when the panel loads. Check the button before hiding sidebar access. This preference is global, persists across restarts and does not change permissions. In developer tools, use the same action with `visible: true` to restore access.

```yaml
action: garden_lighting_manager.set_panel_visible
data:
  visible: false
```

Example of a button that adjusts a light through GLM. It respects the global mode, light permission and external authority.

```yaml
type: button
name: Path light
icon: mdi:lightbulb
tap_action:
  action: perform-action
  perform_action: garden_lighting_manager.set_light
  data:
    entry_id: REPLACE_ME
    light: light.example
    brightness: 35
```

Use an integer from 0 to 100. Zero switches off and omitting `brightness` is equivalent to Auto. Without a schedule, Auto retains the stored target. For multiple lights, replace `light` with `zone`, `group` or both. If both are specified, only common members are selected. Empty selections are rejected.

## Confirmation and alerts

In **Lights → Confirmation and alerts**, set 0–5 retries and an initial delay of 2–60 seconds. By default, GLM sends one command and allows three retries. After each requested transition it waits 5, 10, 20 and 40 seconds respectively before resending or declaring failure. If HA reports the expected brightness sooner, GLM confirms it without waiting for the deadline. HA state reporting may be optimistic; it does not prove that the lamp emits light.

Diagnostics shows the last command, attempts and confirmation. If a command fails permanently, GLM stops retrying that same target. It can recover when the expected value is received. A new target, restored connection or permission, saving the configuration, or restarting can begin a new series. Attempt history is in memory. Use the Diagnostics button or this action to retry a failure. GLM recalculates the current target.

```yaml
action: garden_lighting_manager.retry_light
data:
  entry_id: REPLACE_ME
  light: light.example
```

Persistent alerts are grouped by installation by default. They include an engine with no recent cycle, inaccessible calendars and, in Control, unavailable authorized lights, dimming errors, unknown authority and unconfirmed commands. Handover to a known external authority is normal. The alert is removed when the issues resolve. If HA stops completely, it cannot generate alerts. Retain external supervision where it exists.

## Commissioning

1. Save a backup. Keep Observation and compare the schedule with the installation. Check the Garden dashboard button and simulate an action. Return to Auto. Verify that GLM causes no physical light changes.
2. During an on-site test, select a light with an independent way to recover control. Remove only that light from the previous automation. Do not alter the backup. Configure authority if present and verify that it permits HA to act.
3. Authorize only that light in Observation. Cancel sessions, check targets and review Diagnostics. Activating Control can send commands immediately. If any check fails, stop the test.
4. Test a supported brightness, verify the light physically and compare target, actual state and attempts. Test Auto. Check that the other lights remain under their previous control.
5. With a test device or under controlled conditions, check loss and recovery of availability and authority. Verify that GLM sends no commands while blocked and restores the current target. Also check a supervised restart. Do not deliberately cause a failure of the home's backup system.
6. If there are discrepancies, select Inhibited, check physical output, revoke permission and save before restoring the previous automation. An in-progress command may finish. Record the result before extending control to other lights.
