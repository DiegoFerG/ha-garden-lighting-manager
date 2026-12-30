# Publishing the GLM Wiki / Publicar la Wiki de GLM

[English](#english) · [Español](#español) · [Generated pages](pages)

The files in `wiki/pages/` are generated copies of the stable documentation for **GLM v0.19.0**, not a second editable documentation source. There are 22 reader-facing pages (10 English/Spanish pairs plus two bilingual policies), a sidebar and a footer. The wiki is a separate Git repository; the generated pages are not live merely because this branch exists.

## English

### Before publishing

Review and merge the documentation PR [#61](https://github.com/DiegoFerG/ha-garden-lighting-manager/pull/61) so the canonical documentation is available in the main repository. Confirm that the version documented matches the latest stable release. Keep wiki editing restricted to repository collaborators.

### Option A — publish all pages in a browser using GitHub Codespaces

If Codespaces is available to your account, open the repository on branch `docs/wiki-bilingual`, choose **Code → Codespaces → Create codespace on this branch**, then use its browser terminal. A codespace may consume account credits or quota; close it when finished. No local development computer is required.

1. Check that the generated content matches the source:

   ```bash
   python tools/build_wiki.py --check
   ```

2. Clone the already-initialized wiki into a fresh temporary directory and copy the generated pages. This preserves other wiki pages; it replaces any existing page with the same filename, including Home.

   ```bash
   WIKI_DIR="$(mktemp -d)"
   git clone https://github.com/DiegoFerG/ha-garden-lighting-manager.wiki.git "$WIKI_DIR"
   cp wiki/pages/*.md "$WIKI_DIR/"
   git -C "$WIKI_DIR" status --short
   git -C "$WIKI_DIR" add -- '*.md'
   git -C "$WIKI_DIR" diff --cached --stat
   ```

3. Review the staged files, particularly any existing page that would be replaced. If correct, commit and push to the wiki's currently checked-out default branch:

   ```bash
   git -C "$WIKI_DIR" commit -m "Publish GLM v0.19.0 bilingual documentation"
   git -C "$WIKI_DIR" push origin HEAD
   ```

Never use a forced push or delete unrelated pages. If the clone or push is denied by Codespaces credentials, use Option B rather than adding credentials to the repository. No token is stored in this branch.

4. Open the [live Wiki](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki) and verify the English Home page, Spanish language switch, sidebar, footer, sample links, YAML examples and version badge.

### Option B — publish using only the GitHub web editor

Open a source file in the page inventory below. Click **Raw**, select all text and copy it. In another tab open the [GLM Wiki](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki), choose **New Page**, enter the exact title listed (without .md), select Markdown, paste the content and save. Repeat for the regular pages; use **Edit** for the already-existing Home page. Create Home last, after linked pages are saved. Use **Add a custom sidebar** and **Add a custom footer** (or edit existing entries) for the corresponding special files rather than ordinary pages.

The links in pages may be temporarily incomplete during manual publication. Verify them after all 24 files are published.

### Future updates

Edit the canonical documentation in the primary repository in both languages and review changes through a PR. On the reviewed stable branch, run `python tools/build_wiki.py` and `python tools/build_wiki.py --check`, then publish the generated files using the same workflow. The builder refuses pre-release manifest versions and checks wiki page destinations, local anchors and language switches. It never pushes to GitHub itself.

## Español

Los archivos de `wiki/pages/` son copias generadas de la documentación estable de **GLM v0.19.0**, no una segunda fuente de documentación que se edite por separado. Hay 22 páginas de lectura (10 parejas en inglés y español y dos políticas bilingües), una barra lateral y un pie. La wiki tiene un repositorio Git independiente: crear esta rama no publica sus páginas automáticamente.

### Antes de publicar

Revisa y fusiona la PR de documentación [#61](https://github.com/DiegoFerG/ha-garden-lighting-manager/pull/61) para que la fuente canónica esté disponible en el repositorio principal. Comprueba que la versión documentada coincide con la última versión estable. Mantén restringida la edición de la Wiki a los colaboradores.

### Opción A — publicar todas las páginas desde el navegador con GitHub Codespaces

Si Codespaces está disponible en tu cuenta, abre el repositorio en la rama `docs/wiki-bilingual`, pulsa **Code → Codespaces → Create codespace on this branch** y utiliza la terminal del navegador. Puede consumir cuota o créditos de la cuenta; cierra el codespace al terminar. No necesitas el ordenador de desarrollo.

Ejecuta los comandos de los pasos 1–3 de la sección inglesa, en orden. El primero valida las páginas generadas. Después clonas la Wiki ya inicializada en un directorio temporal nuevo, copias las páginas, revisas los cambios preparados y, solo si son correctos, haces el commit y push.

La copia sustituye las páginas que coinciden por nombre, incluida Home, pero no borra otras páginas de la Wiki. No uses push forzado. Si las credenciales de Codespaces no permiten clonar o publicar en la Wiki, utiliza la opción B. No introduzcas credenciales en el código o en el repositorio. La rama no contiene ningún token.

En la [Wiki publicada](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki) verifica inicio en inglés, selector a español, barra lateral, pie, enlaces de ejemplo, bloques YAML y versión documentada.

### Opción B — publicar únicamente con el editor web de GitHub

Abre uno de los archivos fuente de la tabla de abajo. Pulsa **Raw**, selecciona todo el texto y cópialo. En otra pestaña abre la [Wiki de GLM](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki), pulsa **New Page**, escribe exactamente el título de la tabla (sin .md), selecciona Markdown, pega y guarda. Repite con las páginas normales y utiliza **Edit** para la página Home que ya existe. Crea Home al final, cuando existan las páginas enlazadas. Para los dos archivos especiales usa **Add a custom sidebar** y **Add a custom footer**, o edita los que ya existan, en lugar de crear páginas normales.

Durante la publicación manual habrá enlaces que todavía no funcionen. Compruébalos al terminar los 24 archivos.

### Actualizaciones posteriores

Edita la documentación canónica del repositorio principal en los dos idiomas mediante una PR. En la rama estable revisada ejecuta `python tools/build_wiki.py` y `python tools/build_wiki.py --check`; después publica los archivos generados siguiendo el mismo procedimiento. El generador rechaza versiones preliminares del manifiesto y valida destinos internos, anclas y selectores de idioma. No publica directamente en GitHub.

## Page inventory / Inventario

| Wiki title / Título | Markdown source / Archivo fuente |
|---|---|
| `Actions-es` | [Actions-es.md](https://github.com/DiegoFerG/ha-garden-lighting-manager/blob/docs/wiki-bilingual/wiki/pages/Actions-es.md) |
| `Actions` | [Actions.md](https://github.com/DiegoFerG/ha-garden-lighting-manager/blob/docs/wiki-bilingual/wiki/pages/Actions.md) |
| `Availability-and-authority-es` | [Availability-and-authority-es.md](https://github.com/DiegoFerG/ha-garden-lighting-manager/blob/docs/wiki-bilingual/wiki/pages/Availability-and-authority-es.md) |
| `Availability-and-authority` | [Availability-and-authority.md](https://github.com/DiegoFerG/ha-garden-lighting-manager/blob/docs/wiki-bilingual/wiki/pages/Availability-and-authority.md) |
| `Changelog-es` | [Changelog-es.md](https://github.com/DiegoFerG/ha-garden-lighting-manager/blob/docs/wiki-bilingual/wiki/pages/Changelog-es.md) |
| `Changelog` | [Changelog.md](https://github.com/DiegoFerG/ha-garden-lighting-manager/blob/docs/wiki-bilingual/wiki/pages/Changelog.md) |
| `Code-of-conduct` | [Code-of-conduct.md](https://github.com/DiegoFerG/ha-garden-lighting-manager/blob/docs/wiki-bilingual/wiki/pages/Code-of-conduct.md) |
| `Contributing-es` | [Contributing-es.md](https://github.com/DiegoFerG/ha-garden-lighting-manager/blob/docs/wiki-bilingual/wiki/pages/Contributing-es.md) |
| `Contributing` | [Contributing.md](https://github.com/DiegoFerG/ha-garden-lighting-manager/blob/docs/wiki-bilingual/wiki/pages/Contributing.md) |
| `Design-principles-es` | [Design-principles-es.md](https://github.com/DiegoFerG/ha-garden-lighting-manager/blob/docs/wiki-bilingual/wiki/pages/Design-principles-es.md) |
| `Design-principles` | [Design-principles.md](https://github.com/DiegoFerG/ha-garden-lighting-manager/blob/docs/wiki-bilingual/wiki/pages/Design-principles.md) |
| `Getting-started-es` | [Getting-started-es.md](https://github.com/DiegoFerG/ha-garden-lighting-manager/blob/docs/wiki-bilingual/wiki/pages/Getting-started-es.md) |
| `Getting-started` | [Getting-started.md](https://github.com/DiegoFerG/ha-garden-lighting-manager/blob/docs/wiki-bilingual/wiki/pages/Getting-started.md) |
| `Lovelace-cards-es` | [Lovelace-cards-es.md](https://github.com/DiegoFerG/ha-garden-lighting-manager/blob/docs/wiki-bilingual/wiki/pages/Lovelace-cards-es.md) |
| `Lovelace-cards` | [Lovelace-cards.md](https://github.com/DiegoFerG/ha-garden-lighting-manager/blob/docs/wiki-bilingual/wiki/pages/Lovelace-cards.md) |
| `Security-policy` | [Security-policy.md](https://github.com/DiegoFerG/ha-garden-lighting-manager/blob/docs/wiki-bilingual/wiki/pages/Security-policy.md) |
| `Setup-and-commissioning-es` | [Setup-and-commissioning-es.md](https://github.com/DiegoFerG/ha-garden-lighting-manager/blob/docs/wiki-bilingual/wiki/pages/Setup-and-commissioning-es.md) |
| `Setup-and-commissioning` | [Setup-and-commissioning.md](https://github.com/DiegoFerG/ha-garden-lighting-manager/blob/docs/wiki-bilingual/wiki/pages/Setup-and-commissioning.md) |
| `Shelly-backup-es` | [Shelly-backup-es.md](https://github.com/DiegoFerG/ha-garden-lighting-manager/blob/docs/wiki-bilingual/wiki/pages/Shelly-backup-es.md) |
| `Shelly-backup` | [Shelly-backup.md](https://github.com/DiegoFerG/ha-garden-lighting-manager/blob/docs/wiki-bilingual/wiki/pages/Shelly-backup.md) |
| `Home-es` | [Home-es.md](https://github.com/DiegoFerG/ha-garden-lighting-manager/blob/docs/wiki-bilingual/wiki/pages/Home-es.md) |
| `Home` | [Home.md](https://github.com/DiegoFerG/ha-garden-lighting-manager/blob/docs/wiki-bilingual/wiki/pages/Home.md) |
| `_Sidebar` | [_Sidebar.md](https://github.com/DiegoFerG/ha-garden-lighting-manager/blob/docs/wiki-bilingual/wiki/pages/_Sidebar.md) |
| `_Footer` | [_Footer.md](https://github.com/DiegoFerG/ha-garden-lighting-manager/blob/docs/wiki-bilingual/wiki/pages/_Footer.md) |

For **_Sidebar** and **_Footer**, use the dedicated wiki sidebar/footer editor. / Para **_Sidebar** y **_Footer**, utiliza el editor específico de barra lateral/pie.
