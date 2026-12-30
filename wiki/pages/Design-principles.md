# GLM design and roadmap

> Documentation for stable GLM [v0.19.0](https://github.com/DiegoFerG/ha-garden-lighting-manager/releases/tag/v0.19.0). For other versions, check the release notes.

**English** · [Español](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki/Design-principles-es) · [Documentation index](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki/Home)

GLM should allow the user to configure one light with a schedule directly in Home Assistant and extend the same installation with physical inputs, actions, calendars and multiple controllers. The goal is to complete both basic setup and advanced configuration from the panel without editing GLM code or YAML. Proposals on this page do not imply that the features have been released.

## Three independent decisions

1. **Control permission.** A new light starts in Observation. Once authorized for real control, the light can operate without an additional external restriction. If an authority condition is configured, commands may be sent only when it is met. An unknown signal immediately blocks the affected targets. The grace period applies only to alerts.
2. **Command source.** A switch, push button, presence, a Home Assistant event or an action can request an operation. The input does not grant permission or require a PLC. Use capabilities exposed by Home Assistant and avoid dependencies on manufacturers, models or work-shift codes.
3. **Duration and return to Auto.** An intervention may respect the schedule, last until the next scene, expire after a period or remain until cancelled. A forced ON may bypass twilight conditions and scenes. It must still respect permissions, Observation and Inhibited modes and allow manual OFF.

## User experience

Show essential settings first and reveal advanced options according to the device's capabilities. Usability goal for a first light already available in HA: less than two minutes to save its profile in Observation. Avoid references to external controllers where none exist.

Separate GLM's mode from the system controlling each light. Show the effective source only once. Group shared dependencies and reserve technical identifiers for detailed diagnostics. Preserve settings, automations and counters on update.

## Acceptance scenarios

| Installation | Check |
|---|---|
| One scheduled light | Easy setup without calendars or external authority |
| Multiple lights with scenes and profiles | Independent levels and transitions |
| Conventional switch | Single toggle without requiring a backup controller |
| Multifunction push button | Single, double, triple and long presses with independent targets when available |
| Individual permission | A missing signal only blocks the affected light |
| Shared authority | Group the cause and list blocked targets |
| Hybrid installation | Three backup-controlled lights, a standalone light with a push button and a non-dimmable floodlight can coexist |
| Advanced installation | Combine calendars, priorities and multiple controllers. Test restarts, reconnection and staged recovery |

## Features in stable version 0.19

Version 0.19 includes authority diagnostics, scene forecasts, timeline and responsive cards. Individual permissions and blocking remain independent of presentation. See [Usage and commissioning](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki/Setup-and-commissioning) and [Lovelace cards](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki/Lovelace-cards).
