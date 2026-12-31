# Marketplace submission checklist / Lista de comprobación

Issue #51: first catalog submission targeted for stable 0.21.0, only after a fully bilingual UI and documentation, successful checks and real Home Assistant acceptance. / Primera solicitud al catálogo prevista para 0.21.0 estable, con interfaz y documentación bilingües completas, validaciones y aceptación real.

## Repository readiness

- Repository is public, unarchived; description, topics, issues and MIT license were confirmed on 2026-12-30.
- Integration domain: `global_lighting_manager`; install directory: `custom_components/global_lighting_manager/`; verify against Home Assistant Core including its development branch before submission.
- Required manifest metadata, `hacs.json`, README and brand icon are present. Official validators are authoritative.
- Marketplace validation (`hacs/action`) runs without ignores. Hassfest runs on pushes, PRs and daily.
- Existing Python/JavaScript regression, lint and Home Assistant smoke tests remain enabled. The smoke matrix tests the Marketplace introduction version (2026.11.0) and current stable. This is a proposed compatibility test floor, not yet a claim of minimum compatibility.
- Verify clean install, upgrade from previous stable, permissions, restart/unload and authority recovery on a real/test Home Assistant installation, with Observation mode first. Record the results before declaring a minimum HA version in hacs.json.
- Maintain bilingual documentation; publish stable wiki with the release.
- After all checks pass, publish a full non-prerelease GitHub release. Do not edit historical tags or submit an unverified release.
- Owner forks `hacs/default`, creates a separate branch, adds `DiegoFerG/ha-global-lighting-manager` in sorted order to the `integration` JSON list, opens PR from their personal account. Complete the template truthfully with the stable release URL and successful Marketplace (no ignores) and hassfest runs. Do not request reviews. Wait for catalog approval and verify install from catalog without a custom URL.

## Español

- Metadatos públicos, licencia MIT y topics comprobados; validar dominio frente a Core y su rama de desarrollo.
- Ejecutar Marketplace sin exclusiones y hassfest; mantener pruebas existentes y comprobar compatibilidad en HA 2026.11.0 y estable. No declarar una versión mínima hasta verificar resultados.
- Probar instalación limpia, actualización desde estable anterior, permisos, reinicio y recuperación de autoridad en Home Assistant de prueba, inicialmente en Observación.
- Publicar una release completa estable solo tras superar las pruebas y sincronizar las guías bilingües.
- Enviar la PR personal a `hacs/default` con el repositorio en orden alfabético dentro de `integration` y enlaces a evidencias reales; esperar aceptación y comprobar instalación desde catálogo. No solicitar revisiones.

Official sources: [catalog](https://contributors.home-assistant.io/marketplace/guides/catalog/), [validation](https://contributors.home-assistant.io/marketplace/reference/validation/), [hacs.json](https://contributors.home-assistant.io/marketplace/reference/hacs-json/).
