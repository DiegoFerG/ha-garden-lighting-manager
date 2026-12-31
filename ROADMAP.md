# GLM roadmap to 1.0.0

**English** · [Español](ROADMAP.es.md) · [Open issues](https://github.com/DiegoFerG/ha-global-lighting-manager/issues?q=is%3Aissue+is%3Aopen)

**Approved plan: 30 December 2026.** Starting point: stable 0.20.0; develop at 0.21.0-beta.9 (prerelease candidate). This document describes future objectives, not features already delivered or publication dates. 1.0.0 will be the first complete, mature release: none of these roadmap capabilities is deferred by default until after 1.0.

**0.21 migration gate:** Global Lighting Manager identity, domain change and tested Garden JSON v1 export/import before stable 0.21.0 ([#89](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/89)).

- Gate: explain disabled Control and external authority recovery ([#91](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/91)).

- Continuous night-only application conditions ([#92](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/92)): beta 6 implementation; field validation pending.

- Hierarchical zones and cross-functional groups ([#96](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/96)): beta 8 model, inherited targeting and migration; beta 9 complete tree and group UX; required before stable 0.21.0.

## Versioning policy

Use `MAJOR.MINOR.PATCH`:
- `0.21.0`, `0.22.0`, etc.: a significant new functional stage, with its own branch and validation.
- `0.21.1`, `0.21.2`, etc.: compatible fixes and small refinements without opening a new stage. The last number no longer stays at zero.
- `0.22.0-beta.1`, `0.22.0-beta.2`, `0.22.0-rc.1`: prereleases of the upcoming version, not stable releases. A substantial functionality or architectural change requires the next stage rather than a patch.
- `1.0.0`: complete validated version, with no new features beyond the last approved RC.

## Approved functional roadmap

| Version | Stage | Scope | Issues |
|---|---|---|---|
| 0.21.0 | User experience and Marketplace | Basic/intermediate/advanced views, contextual wizards, search, light/input onboarding and maintenance, gesture detection, configuration revisions, discovery inbox, help, EN/ES docs, Wiki and feedback channels; first catalog submission after validation. | [#43](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/43) · [#44](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/44) · [#48](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/48) · [#49](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/49) · [#50](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/50) · [#51](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/51) · [#52](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/52) · [#53](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/53) · [#56](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/56) · [#57](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/57) · [#96](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/96) |
| 0.22.0 | Presentation and cards | GLM Visual, Minimal and Custom, per-user/per-card selection, Lovelace catalog and automatic composition, quick timers, public API baseline; preserve existing graphical cards. | [#83](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/83) · [#45](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/45) · [#46](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/46) |
| 0.23.0 | Statistics and energy | Consumption by installation/light/zone/group, periods, operating hours, coverage, anomalies, visual/minimal cards and optional sensors; avoid double counting. | [#47](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/47) |
| 0.24.0 | Reliable command delivery | Per-device tolerances, actual confirmation, retries, silent failures, redundant commands and individual alerts. | [#70](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/70) |
| 0.25.0 | Transitions and recovery | Turn-off protection, selective recovery upon reconnect, stale-target cancellation, restart/reload and LOGO! authority recovery. | [#71](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/71) |
| 0.26.0 | External interventions | Optional external command detection, return policies, source/conflict diagnostics and coexistence with HA and other managers. | [#72](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/72) · [#48](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/48) |
| 0.27.0 | Device compatibility | Binary lights, capability discovery, differentiated transitions, per-device response and delivery settings. | [#55](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/55) · [#73](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/73) |
| 0.28.0 | Sensors and solar engine | Hysteresis and oscillation/loop/burst protection, stale and invalid data, alternatives, missing solar events, DST and calendars. | [#77](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/77) |
| 0.29.0 | Templates and scene capture | Capture states, import compatible HA scenes, share partial profile/scene/action templates, reusable library and safe mapping. | [#78](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/78) |
| 0.30.0 | Advanced input manager | Multi-button remote library and definitions, native/virtual gestures, debouncing, hold/release, dimming and safety limits, import/export. | [#74](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/74) |
| 0.31.0 | Smart zones | Presence and occupancy, custom contexts, reuse the 0.21 zone hierarchy, native HA area suggestions, functional classification and aggregate sensors. | [#76](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/76) |
| 0.32.0 | Advanced schedules | Skip next change, suspend until date, one-shot schedules, exceptions, quick editing, tags and filters; restore current scene. | [#75](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/75) |
| 0.33.0 | Global intensity control | Scale levels while preserving original proportions, scoped control, exclusions, temporary interventions, cards and validated services. | [#79](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/79) |
| 0.34.0 | Color lighting | RGB and color temperature, mixed scenes, transitions, capability detection, per-attribute manual interventions and compatibility. | [#80](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/80) |
| 0.35.0 | Adaptive lighting | Intensity curves by time, sun and lux; smooth transitions, intervals, limits and context-driven suspension in the same engine. | [#81](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/81) |
| 0.36.0 | Integrated simulator | Virtual clock, accelerated days, virtual devices and scenarios, failures/authority, decision visualization and complete isolation from real control. | [#84](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/84) |
| 0.37.0 | GLM Script (GLMS) | Native declarative language, grammar/AST, sandboxed interpreter, validator, parameters, loops, conditions, parallelism, limits, code editor and library. | [#85](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/85) |
| 0.38.0 | GLM Animated Actions | Entry/exit animations and bounded repetition, reversible paths, brightness/color sequences and transitions, priority integration, cancellation and simulator. | [#86](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/86) |
| 0.39.0 | GLMS visual editor | Original block-based editor, GLMS generation, lossless representable import, validation, debugging and simulated preview. | [#87](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/87) |
| 0.40.0 | Final stabilization | Audit, performance, script/simulator safety and isolation, regressions, migration/rollback, HA compatibility, accessibility, translations, diagnostics and support. | [#82](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/82) · [#52](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/52) |
| 1.0.0 | First complete release | All preceding capabilities implemented and validated; approved release candidate, documentation and Marketplace, release without adding features beyond the final RC. | [#88](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/88) |

### Sequence and dependencies

1. **0.21–0.23: experience, presentation and energy.** Keep features delivered in the 0.21 betas and preserve compatibility; complete redistributed work in its assigned stages. First default catalog proposal: fully bilingual and validated stable 0.21.0, with real installation tests. Approval depends on external maintainers.
2. **0.24–0.28: core robustness.** Critical risks affecting an earlier release must be fixed before publication (in a patch where appropriate); do not wait for a later enhancement stage to address a blocking defect.
3. **0.29–0.33: advanced automation.** Retain one resolver, permissions and authority. New entities or templates do not grant real control permissions.
4. **0.34–0.35: advanced lighting.** Color before continuous adaptation; do not send unsupported attributes and maintain adequate baseline illumination.
5. **0.36–0.39: advanced creation.** The simulator precedes GLMS; the native language precedes animation and the block editor. Text and visual editors share an AST, validator and interpreter; sequences deliver targets to the GLM resolver, never direct commands bypassing it. The simulator is isolated and does not invoke physical services. The visual editor generates the same GLMS as hand-written code and preserves non-representable code.
6. **0.40 and 1.0: stabilization and release.** Final audit and regression matrix; all approved capabilities are required for 1.0. Verify evidence, not merely the version number.

## Requirements for every version

- [ ] Independent feature branch; preserve main as stable, develop in develop/feature branches and integrate through reviewable changes. Keep the roadmap common to main and develop.
- [ ] Issue acceptance criteria, unit/integration/frontend/compatibility tests, regression and authority, permission and recovery scenarios (#82). Test representative installations; virtual tests issue no physical commands and real tests require authorization.
- [ ] Migration/rollback and preservation of permissions, data, configurations and existing cards. Do not remove functionality to simplify the UI.
- [ ] Complete EN/ES (English primary), HA themes, mobile and desktop, keyboard/accessibility; maintain documentation, Wiki, changelog, public API and examples. Expose data when the corresponding feature exists (#44, #45, #46, #52, #56, #57).
- [ ] Beta prerelease, fix issues in revisions, RC where appropriate; verify CI, hassfest, Marketplace and supported HA versions; publish stable only with evidence. Catalog admission depends on external review.
- [ ] Keep issues open until acceptance is demonstrated, label using existing issue forms (enhancement + feedback for features, documentation/beta-testing where appropriate) and priority. Review scope changes in the roadmap before reassignment.

## 1.0 release criteria

[#88](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/88) and [#82](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/82) track final validation. Every approved capability must be available and tested; do not confuse roadmap plans with a release. No dates are committed. Update the roadmap explicitly in both languages and both branches.
