# Wiki publication / Publicación de la wiki

[English](#english) · [Español](#español)

## English

The English-first bilingual wiki is generated from the repository's reviewed documentation. Do not edit generated pages directly. Update the English and Spanish guides together in the release PR; verify version-specific instructions, examples and screenshots before tagging. The wiki always identifies the latest stable release, never betas.

- Generate locally: `python tools/build_wiki.py` and then `python tools/build_wiki.py --check`. The output is ignored by Git.
- GitHub Actions → **Publish stable Wiki** runs on published non-prerelease releases. Changes to the publisher or generator merged into main also trigger a non-publishing dry run. The job compares the manifest and latest release tag before publishing. The release tag must include the publisher and complete updated bilingual sources.
- To test or republish stable documentation after a documentation-only correction, choose **Run workflow** on `main`. Leave **Publish changes** unchecked for a dry run, then check it when ready. The manifest must match the latest release.
- The job uses the ephemeral `GITHUB_TOKEN` with job-scoped contents write permission, no personal token. If permissions prevent wiki publication, do not bypass protections; use the manual fallback below.
- Keep editing restricted to collaborators. Only generated files are overwritten; unrelated wiki pages are preserved; no force push. Concurrent edits cause a normal push failure; review and rerun.
- A release created using another workflow's GITHUB_TOKEN may not trigger a release workflow. In that case run this workflow manually on stable main after the release.

Manual fallback (Codespaces on stable main, using your authorized GitHub session):

```bash
python tools/build_wiki.py
python tools/build_wiki.py --check
WIKI_DIR="$(mktemp -d)"
git clone https://github.com/DiegoFerG/ha-global-lighting-manager.wiki.git "$WIKI_DIR"
cp wiki/pages/*.md "$WIKI_DIR/"
git -C "$WIKI_DIR" status --short
git -C "$WIKI_DIR" add -- '*.md'
git -C "$WIKI_DIR" diff --cached --stat
git -C "$WIKI_DIR" commit -m "docs: synchronize stable GLM wiki"
git -C "$WIKI_DIR" push origin HEAD
```

Review the staged diff before committing, skip commit/push if nothing changed, and check the [published Wiki](https://github.com/DiegoFerG/ha-global-lighting-manager/wiki).

## Español

La wiki bilingüe tiene como fuente la documentación revisada del repositorio. No edites las páginas generadas directamente. Actualiza las guías inglesa y española en la PR de release, revisando instrucciones específicas de versión, ejemplos y capturas antes de etiquetar. La wiki identifica exclusivamente la última versión estable.

- Genera con `python tools/build_wiki.py` y valida con `python tools/build_wiki.py --check`. Git ignora los archivos generados.
- GitHub Actions → **Publish stable Wiki** se ejecuta al publicar una release no preliminar. Los cambios del publicador o generador en main también ejecutan una simulación sin publicar. Comprueba el manifiesto y la etiqueta de la última release antes de publicar. La etiqueta de release debe incluir el publicador y las fuentes bilingües actualizadas.
- Para probar o republicar tras una corrección documental, pulsa **Run workflow** en `main`. Deja **Publish changes** desmarcado para simular la publicación, y márcalo para publicar. El manifiesto debe coincidir con la última release.
- Usa el token temporal de Actions con escritura limitada al trabajo de publicación, sin token personal. Si GitHub impide escribir en la wiki, no eludas las protecciones: utiliza la alternativa manual.
- Restringe la edición a colaboradores. Solo se sustituyen los archivos generados; no se borran otras páginas ni se fuerza el push. Ante una edición simultánea, revisa y vuelve a ejecutar.
- Una release creada por otro workflow con GITHUB_TOKEN podría no disparar el evento; en ese caso ejecuta manualmente el workflow desde main estable después de publicar la release.

Como alternativa manual, ejecuta los comandos de la sección inglesa desde Codespaces en main estable. Revisa los cambios antes del commit, omítelo si no hay diferencias y verifica la [wiki publicada](https://github.com/DiegoFerG/ha-global-lighting-manager/wiki).
