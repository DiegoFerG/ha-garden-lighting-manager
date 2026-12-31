# Garden Lighting Manager to Global Lighting Manager migration

**English** · [Español](../migracion-global.md)

The change of domain from `garden_lighting_manager` to `global_lighting_manager` requires a fresh installation. Do not run both integrations together. Beta 4 field acceptance must be completed before the stable 0.21.0 release.

## Before removing Garden

1. Create and download a complete Home Assistant backup. Keep the installed Garden release (for example v0.21.0-beta.3) and any external resources and automations. Check whether independent backup control, such as LOGO!, is available.
2. Save pending changes in GLM. In **Settings → Backups and settings**, select **Download settings**. Check that the JSON contains `version: 1` and `cfg`, including lights, profiles and actions. Keep a private copy; never publish it on GitHub.
3. Record installation names, GLM entities, entry ID, individual permissions and external automations. Export one copy per installation, not just a previous revision.
4. Cancel active temporary actions and local timers. Confirm independent backup control before withdrawing GLM. Switch Garden to Observation and ensure no two controllers send commands.
5. Remove Garden config entries in **Settings → Devices & services**. Uninstall the Garden package from Marketplace and restart. Do not delete the physical device entities. Check that the old component is no longer active.

## Install Global and import

1. Once the Global beta is published, install the designated version from the renamed repository. If Marketplace retains the previous repository record, remove it and add the new repository URL. Restart Home Assistant.
2. Add Global Lighting Manager and create an installation with the same name and at least one existing light. Start in Observation.
3. In **GLM → Settings → Backups and settings**, load the JSON file (or paste its contents into the JSON area). Select **Preview import**. The backup becomes a local draft with all `live` permissions disabled. Check lights, zones, groups, profiles, calendars, actions, inputs, conditions, delivery and backup settings.
4. Select **Save** and review the result and diagnostics. Do not activate Control until Garden is no longer active and backup control is ready. Reauthorize lights individually and activate Control when appropriate.
5. Check every device, gestures and scenes, action cancellation, transitions and authority recovery. On LOGO! installations, check that heartbeat and external automations use the correct entities before handing authority back to HA.

## What is retained and what must be checked

JSON v1 contains GLM configuration, not a complete HA backup: it excludes active sessions, ongoing manual states, energy history, decision journal, previous revisions and external settings. Live permissions are disabled on import. The new HA entry has a new ID. GLM-generated entity IDs and their histories are not guaranteed to survive reinstallation. Physical light entities are retained if their own integrations are not removed.

Card types `custom:glm-*` remain unchanged. Global attempts to migrate a single existing local Lovelace module to `/global_lighting_manager/glm-actions.js`; for YAML resources or duplicates, update the URL manually and reload the browser. Update links from `/garden-lighting` to `/global-lighting`, services from `garden_lighting_manager.*` to `global_lighting_manager.*`, entry IDs and GLM entities in automations, cards and external supervision. Do not replace physical light entity IDs.

### If Control is disabled

In Overview or Diagnostics, open “Why can't I enable Control?”. Individual light permissions do not change the master mode or grant external authority. Save settings, authorize lights and check engine health, availability and targets. If a guard is configured, check its current and required states and coordinate handover from the external backup controller; do not remove the guard to force control. A standalone installation does not require an external guard. Stop active sessions before enabling Control; enabling it may immediately issue commands.

### Pending field validation

- [ ] Verify `global_lighting_manager.*` services, new entity IDs and entry IDs in external automations.
- [ ] Verify heartbeat, loss and return of LOGO! authority (if present), without Garden coexistence.
- [ ] Check cards, gestures and schedules after restart. Confirm Observation issues no commands.

## Rollback

If the test fails, leave backup control in charge, disable Global and remove its entries and package before reinstalling Garden. Restore the complete pre-migration HA backup if entity registries and history must be recovered, or reinstall the same Garden release and use its JSON backup in Observation. Never activate both engines. Check the Lovelace module and backup automations before restoring Control.
