# Garden Lighting Manager

[Español](README.md) · [Contributing](CONTRIBUTING.md) · [MIT](LICENSE)

Version 0.1.0 is an observation-only preview for Home Assistant. Choose a name and a set of lights to create a sensor counting the lights that are on. Its attributes list missing or unavailable entities. If all states are missing, the count is unknown. This version never sends commands to lights. Scheduling, scenes and temporary overrides are planned.

## Installation

1. In HACS, open Custom repositories and add https://github.com/DiegoFerG/ha-garden-lighting-manager as an Integration.
2. Download Garden Lighting Manager and restart Home Assistant.
3. Open Settings → Devices & services → Add integration. Search for Garden Lighting Manager, enter a name and select lights.

For manual installation, copy `custom_components/garden_lighting_manager` into the Home Assistant configuration directory under `custom_components`, restart and follow step 3.
