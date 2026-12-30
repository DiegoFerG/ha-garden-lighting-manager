# Optional local backup · experimental

> Documentation for stable GLM [v0.19.0](https://github.com/DiegoFerG/ha-garden-lighting-manager/releases/tag/v0.19.0). For other versions, check the release notes.

**English** · [Español](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki/Shelly-backup-es) · [Documentation index](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki/Home)

Example for a standalone Shelly Dimmer Gen4 with `light:0` and an `input:0` configured as a switch. It is not distributed with the integration downloaded through HACS. **It does not replace a PLC arbitration script.** It has not been tested on hardware. Do not enable it remotely on a light that is in service.

## Contract

- The script toggles when it detects a physical change on S1, stores the last command in KVS and provides a device-managed local endpoint. S2 remains free. The initial switch position does not generate a press.
- GET returns `record` in the format `sequence:unix_seconds:percentage`. HA interprets the action without toggling again. If the sequence goes backwards or the clock is missing, sending is blocked; check local data before resuming.
- POST requires the sequence seen by HA, a recent issuance time, level, transition, manual brightness and Arrival expiration. The script rejects a command calculated before a physical change. Requests are made using HA's REST service. Do not put passwords in the panel or code.
- While Arrival is active, local expiration switches the light off with a 3 s margin if HA's recovery command does not arrive. A valid new command with expiration 0 or a physical change cancels the deadline. The dimmer does not execute solar scenes. Local expiration resides in memory. After a full device restart, startup must be OFF. After restarting only the script, verify the state and synchronization before relying on backup.
- If the script stops, detached S1 no longer controls the output. The switch must be tested on site. Remote commands are not accepted without synchronized time. Manual brightness starts at 100% and is updated when commands arrive.

## Bench test

1. Confirm model, firmware, calibration, stable brightness, clock and existing configuration. Save a backup. Keep the device on the local network with authentication enabled and do not expose the endpoint to the Internet.
2. On a dedicated device, create the string KVS key `glm_action` with value `0:0:0` for the first time if it does not exist. Do not reset an existing counter. Prepare [glm-local.js](https://github.com/DiegoFerG/ha-garden-lighting-manager/blob/v0.19.0/extras/shelly/glm-local.js) and check the script ID. Use detached S1 only when local operation can be verified. Configure automatic script start and an initially off output.
3. Test both edges, output states and sequence updates locally. Check again after restarting. If it fails, disable the script and restore the previous input configuration.
4. Adapt [example.yaml](https://github.com/DiegoFerG/ha-garden-lighting-manager/blob/v0.19.0/extras/shelly/example.yaml) to your local HA configuration. Configure both references in secrets.yaml. For multiple devices, use distinct names, URLs, credentials, IDs and commands. Do not duplicate top-level YAML sections. Validate configuration before restarting.
5. In GLM, assign the actual REST sensor ID to Local command sensor and `glm_local` to REST command. The latter corresponds to the action `rest_command.glm_local`. Retain the native light entity to read its state. Check in Observation.
6. With the bench light authorized, test Arrival and verify that GET indicates an expiration. Test cancellation before expiration, a physical change during Arrival, network loss until expiry, and recovery. Do not migrate if any test fails.

[Manufacturer HTTP API](https://shelly-api-docs.shelly.cloud/gen2/Scripts/APIs/HTTPServer/) · [HA REST command](https://www.home-assistant.io/integrations/rest_command/)
