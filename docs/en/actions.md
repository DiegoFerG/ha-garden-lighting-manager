# GLM actions (introduced in 0.4)

**English** · [Español](../Acciones.md) · [Documentation index](index.md)

Under **Actions → + New action**, select the behavior. Configure participating lights before saving. Priority only resolves conflicts between actions competing for the same light, after applying blocks.

| Type | Automatic start | End | Initial priority |
|---|---|---|---|
| Ambient | On entering the configured state | Cancellation, optional duration or leaving the state if selected | 40 |
| Temporary | On entering the configured state | Cancellation or mandatory duration expires | 60 |
| Event | While the state and conditions are met | When no longer met, with optional delay | 70 |

Initial values apply when an action is created. Changing its type retains priority. Stop the action before changing its type. Activating an action from the panel or its switch bypasses automatic filters. An Event requires an entity; manual activation is a **30-second test** that can send commands if real control is enabled. Cancelling an active Event prevents it from resuming until its condition becomes false and then true again. If the sensor becomes unavailable, the condition is no longer met.

An Ambient action respects manual control. A Temporary action may suspend an earlier manual override and restores the current base when it ends. A later manual intervention excludes that light during the session. If restart is enabled, another transition into the state or another ON command renews the duration without reintroducing excluded lights. Choosing Cancel in the panel always stops the session. For an Event, you can choose whether it overrides manual mode and, if so, whether manual interruption is allowed.

## Movement example

Create a Temporary action of 3 minutes with restart enabled. Choose the door detector as the entity and `on` as its state. In the AND group, add two conditions:

- Path detector equal to `off`, stable for 30 seconds.
- Entity `sun.sun`, attribute `elevation`, less than −3 (enter `-3`).

Motion at the door starts the timer only if both filters are met at that time. The end of motion does not shorten the session. This estimates the direction of movement. Stable time refers to the HA state, even when comparing an attribute. Last activation measures time since the last `on` recorded by GLM and requires prior observation. It does not reconstruct detections that occurred while HA was offline.

AND requires every condition, OR at least one, and NOT none. Negation does not turn an unknown value into true. Time conditions use the HA time zone, include the start, exclude the end and support intervals crossing midnight. For Events, filters are also evaluated during the session.

## Continuous application conditions (0.21 beta 6)

Open **Actions → [action] → Application conditions → Only at night**. Choose all destinations or particular lights, zones and groups (union); the original participation and exclusions still apply. The configured solar elevation threshold defaults to −6°, matching civil twilight; adjust it to the relevant schedule. At descending crossing the action applies; at ascending crossing it withdraws only its own targets. The same astronomical calculator as the profiles is used. If solar data is unknown the conditioned target stays pending.

The action stays active, countdown and priority unchanged, while waiting. Unconditioned targets work normally. Cancellation or expiry before dusk prevents any later application. Other actions or scheduled/manual targets remain eligible according to existing rules. The action editor's automatic activation conditions are separate. Pending destinations appear in Overview, Diagnostics and action cards. Manual activation bypasses automatic activation filters but never the continuous conditions. Existing actions remain unchanged until configured. Only the solar condition is implemented in this beta; other sources are future extensions.

## Compatibility

The previous Arrival and Special types are interpreted as Temporary and Ambient respectively, without changing action keys or entities. An older Arrival with cancellation when leaving the state retains that exception until the option is cleared. Export a backup from Backups before updating if you need to return to a previous version.

## Physical inputs and manual control

Under **Lights → Buttons and switches**, choose **＋ Binding** and select a source.

- For a button, inspect the `event_type` attribute of the `event.*` entity or the exact state of a `sensor.*` in Developer tools → States. Create one binding for each gesture. GLM requires the source to distinguish gestures. A sensor repeating the same value without changing state requires an automation.
- For a switch or detector, choose an edge, any change, or a maintained position. If the device already switches locally and its entity reflects the output, use **Follow state**. For a detached input, use **Toggle light**.
- For HA bus events, select **HA automation**. Save and use the two editor IDs in the automation action. Avoid binding the same event twice. Do not trigger on an output controlled by that rule.

```yaml
action: global_lighting_manager.run_input
data:
  entry_id: "replace_with_installation_id"
  input_id: "replace_with_binding_id"
```

Choose a light, zone or group. Apply scene uses the brightness of a shared default scene, including per-light overrides. Actions use their own targets and priorities. An event action uses the 30-second test activation. Save and check **Diagnostics → Recent input commands**. An accepted command can be overridden by another action; also check the actual state.

## Duration and recovery

| Option | Behavior |
|---|---|
| Immediate | One-second pulse. A long transition can prevent reaching the target before returning. |
| Next scene | Ends at the next calculated change. If absent, remains until a manual command or Auto. |
| After a delay | 1–604800 seconds. Restart preserves the end time. |
| Until cancelled | Remains until another manual command or Auto. |
| Forced | Ignores lux, scenes and actions while active. Survives restart. Repeat the gesture to turn it off, or use Off or Auto in GLM. |
| While ON or OFF | Recalculated from the current position. Manual control takes precedence. If multiple positions match, the first is used per light. |

Manual interventions are stored with their absolute expiry. The last input outcome is transient and cleared on reload or configuration save. Edges from unknown, restored or unavailable states are ignored, including the first gesture if the source had no valid state. A maintained position is re-evaluated when the signal returns.

To detect gestures in the panel, open **Lights → Buttons and switches → Detect input**. The detector requires distinguishable entity states or events. For bus signals, use `run_input` from an HA automation. Lux conditions support a single threshold or hysteresis and dwell time. Commands respect permissions and external authority.
