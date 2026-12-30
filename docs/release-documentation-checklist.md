# Stable documentation checklist / Lista de documentación estable

The published wiki remains on the current stable release until the next complete stable release. Do not copy stable guides over newer prerelease features. The first default Marketplace catalog candidate is stable 0.21.0, with English as fallback and complete Spanish coverage. Before that release:

- Reconcile the current development docs, including physical inputs, energy, public data, diagnostics and the RC validation guide, with the English-first layout in main.
- Preserve the existing Spanish originals as documented by `tools/build_wiki.py` and provide full equivalent English guides. Include new user-facing guides in the generator's page mapping and both indexes.
- Update the manifest version, bilingual READMEs and version references, changelogs, release notes, screenshots and examples together. Ensure access to the Wiki, Issues and Discussions from both languages.
- Verify the panel, card editors, cards, config flow, entity names, services, diagnostics and error messages in English and Spanish. Preserve existing entity IDs, user-defined names and exported schema keys. A fallback locale must use English.
- Run the stable documentation validator and Marketplace and hassfest checks, verify the release tag contains the generator and all source files, then publish the stable release. Confirm synchronization in Actions. Releases created with the workflow token may not trigger a downstream release workflow; explicitly dispatch Publish stable Wiki on main, validate the dry run and publish, then verify both public homes match the stable tag.
- Never publish an RC as stable, nor silently replace newer development documentation with older stable content.

Español: antes de publicar la siguiente versión estable, reconciliar las novedades documentadas en desarrollo (entradas físicas, energía, datos públicos, diagnóstico y validación RC) con la estructura bilingüe de main. Mantener los originales y traducir íntegramente las novedades; incorporarlas al generador y a ambos índices. Actualizar versiones, historial, ejemplos, capturas y notas de release conjuntamente, ejecutar todas las validaciones oficiales y comprobar la sincronización de la wiki. No publicar una candidata ni reemplazar documentación nueva por una versión antigua.

See #56, #57, #51 and #44.
