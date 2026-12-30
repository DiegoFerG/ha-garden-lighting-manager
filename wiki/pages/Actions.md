# GLM actions (introduced in 0.4)

> Documentation for stable GLM [v0.19.0](https://github.com/DiegoFerG/ha-garden-lighting-manager/releases/tag/v0.19.0). For other versions, check the release notes.

**English** · [Español](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki/Actions-es) · [Documentation index](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki/Home)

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

## Compatibility

The previous Arrival and Special types are interpreted as Temporary and Ambient respectively, without changing action keys or entities. An older Arrival with cancellation when leaving the state retains that exception until the option is cleared. Export a backup from Backups before updating if you need to return to a previous version.
