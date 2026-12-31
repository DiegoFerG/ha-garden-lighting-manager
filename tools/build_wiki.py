#!/usr/bin/env python3
"""Build a versioned bilingual GitHub Wiki from repository Markdown.

Run: python tools/build_wiki.py [--check]
No network, credentials, wiki edits or pushes are performed by this script.
"""
from __future__ import annotations

import argparse
import json
import posixpath
import re
from pathlib import Path
from urllib.parse import quote, unquote

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "wiki" / "pages"
REPO = "https://github.com/DiegoFerG/ha-global-lighting-manager"
WIKI = REPO + "/wiki/"
MANIFEST = ROOT / "custom_components/global_lighting_manager/manifest.json"

# Spanish originals keep historical paths as canonical sources.
PAIRS = [
    ("Home", "Documentation index", "Inicio", "docs/en/index.md", "docs/es/index.md"),
    ("Getting-started", "Getting started", "Primeros pasos", "README.md", "README.es.md"),
    ("Setup-and-commissioning", "Setup and commissioning", "Uso y puesta en servicio", "docs/en/setup.md", "docs/Guia.md"),
    ("Global-migration", "Garden to Global migration", "Migración de Garden a Global", "docs/en/migration-global.md", "docs/migracion-global.md"),
    ("Actions", "Actions and conditions", "Acciones y condiciones", "docs/en/actions.md", "docs/Acciones.md"),
    ("Availability-and-authority", "Availability and authority", "Disponibilidad y autoridad", "docs/en/availability.md", "docs/disponibilidad.md"),
    ("Lovelace-cards", "Lovelace cards", "Tarjetas Lovelace", "docs/en/lovelace-cards.md", "docs/tarjetas-glm.md"),
    ("Design-principles", "Design principles", "Principios de diseño", "docs/en/design-principles.md", "docs/principios-glm.md"),
    ("Shelly-backup", "Optional Shelly backup", "Respaldo Shelly opcional", "docs/en/shelly-backup.md", "extras/shelly/README.md"),
    ("Energy", "Energy", "Energía", "docs/en/energy.md", "docs/energia.md"),
    ("Public-data", "Public data", "Datos públicos", "docs/en/public-data.md", "docs/datos-publicos.md"),
    ("Changelog", "Changelog", "Historial de cambios", "CHANGELOG.md", "CHANGELOG.es.md"),
    ("Contributing", "Contributing", "Contribuir", "CONTRIBUTING.md", "CONTRIBUTING.es.md"),
]
COMMON = [
    ("Security-policy", "SECURITY.md"),
    ("Code-of-conduct", "CODE_OF_CONDUCT.md"),
]
PAGE_SOURCES: dict[str, tuple[str, str]] = {}
SOURCE_PAGES: dict[str, str] = {"README.en.md": "Getting-started"}
for slug, _, _, en, es in PAIRS:
    PAGE_SOURCES[slug] = (en, "en")
    PAGE_SOURCES[slug + "-es"] = (es, "es")
    SOURCE_PAGES[en] = slug
    SOURCE_PAGES[es] = slug + "-es"
for slug, source in COMMON:
    PAGE_SOURCES[slug] = (source, "both")
    SOURCE_PAGES[source] = slug

# Inline Markdown destinations, including anchors. Images use pinned raw assets.
LINK = re.compile(r"(!?)\[([^\]\n]+)\]\(([^)\s]+)\)")
HEADING = re.compile(r"^#{1,6}\s+(.+?)\s*$", re.M)
NAMED_ANCHOR = re.compile(r'<a\s+(?:name|id)="([^"]+)"\s*></a>', re.I)
FENCE = re.compile(r"^\s*(\x60{3,}|~{3,})")

def read(path: str) -> str:
    return (ROOT / path).read_text(encoding="utf-8")

def wiki_url(slug: str) -> str:
    return WIKI + quote(slug, safe="-")

def version() -> str:
    value = json.loads(MANIFEST.read_text(encoding="utf-8"))["version"]
    if re.fullmatch(r"\d+\.\d+\.\d+", value) is None:
        raise ValueError(f"Refusing to build the public stable wiki from pre-release {value!r}.")
    return value

def normalize_source(source: str, link: str) -> str:
    return posixpath.normpath(posixpath.join(posixpath.dirname(source), unquote(link)))

def rewrite(source: str, text: str, release: str) -> str:
    def replace(match: re.Match[str]) -> str:
        image, label, href = match.groups()
        if href.startswith(("http://", "https://", "mailto:", "#")):
            return match.group(0)
        raw, sep, fragment = href.partition("#")
        target = normalize_source(source, raw)
        if target.startswith("../") or target.startswith("/"):
            raise ValueError(f"Link leaves repository: {source}: {href}")
        path = ROOT / target
        if not path.exists():
            raise ValueError(f"Missing source link: {source}: {href} -> {target}")
        if image:
            url = f"https://raw.githubusercontent.com/DiegoFerG/ha-global-lighting-manager/v{release}/{quote(target, safe='/')}"
        elif target in SOURCE_PAGES:
            url = wiki_url(SOURCE_PAGES[target])
        else:
            kind = "tree" if path.is_dir() else "blob"
            url = f"{REPO}/{kind}/v{release}/{quote(target, safe='/')}"
        if sep:
            url += "#" + quote(unquote(fragment), safe="-_")
        return f"{image}[{label}]({url})"

    # Preserve code examples verbatim.
    output = []
    fence = None
    for line in text.splitlines(keepends=True):
        marker = FENCE.match(line)
        if marker:
            char = marker.group(1)[0]
            if fence is None:
                fence = char
            elif fence == char:
                fence = None
            output.append(line)
        else:
            output.append(line if fence else LINK.sub(replace, line))
    if fence is not None:
        raise ValueError(f"Unclosed fenced code block in {source}")
    return "".join(output)

def stamp(body: str, lang: str, release: str) -> str:
    stable = f"[v{release}]({REPO}/releases/tag/v{release})"
    notes = {
        "en": f"> Documentation for stable GLM {stable}. For other versions, check the release notes.\n",
        "es": f"> Documentación de GLM estable {stable}. Para otras versiones, consulta las notas de versión.\n",
        "both": f"> Stable GLM / GLM estable {stable}. Check the corresponding release notes / Consulta las notas de la versión correspondiente.\n",
    }
    header, sep, rest = body.partition("\n")
    return header + "\n\n" + notes[lang] + "\n" + rest.lstrip("\n") if sep else body + "\n\n" + notes[lang]

def build(release: str | None = None) -> dict[str, str]:
    release = version() if release is None else release
    pages: dict[str, str] = {}
    for slug, (source, lang) in PAGE_SOURCES.items():
        document = rewrite(source, read(source), release)
        if slug == "Home":
            document = document.replace("bilingual navigation under development.", "bilingual documentation portal.")
            document = document.replace("The wiki will be generated or updated from the reviewed stable documentation.", "This wiki is generated from the reviewed stable documentation.")
        elif slug == "Home-es":
            document = document.replace("navegación bilingüe en desarrollo.", "portal de documentación bilingüe.")
            document = document.replace("La wiki se actualizará a partir de la documentación estable revisada.", "Esta wiki se genera a partir de la documentación estable revisada.")
        pages[slug + ".md"] = stamp(document, lang, release).rstrip() + "\n"
    sidebar = ["# GLM · Documentation", "", f"Stable / Estable: [v{release}]({REPO}/releases/tag/v{release})", "",
               "**English | Español**", ""]
    for slug, en, es, _, _ in PAIRS:
        sidebar.append(f"- [{en}]({wiki_url(slug)}) · [{es}]({wiki_url(slug + '-es')})")
    sidebar.extend(["", "**Community / Comunidad**", "",
                    f"- [Discussions / Consultas]({REPO}/discussions)",
                    f"- [Issues / Incidencias]({REPO}/issues/new/choose)",
                    f"- [Security / Seguridad]({wiki_url('Security-policy')})",
                    f"- [Code of conduct / Código de conducta]({wiki_url('Code-of-conduct')})",
                    f"- [Releases / Versiones]({REPO}/releases)"])
    pages["_Sidebar.md"] = "\n".join(sidebar) + "\n"
    pages["_Footer.md"] = (
        f"[English home]({wiki_url('Home')}) · [Inicio en español]({wiki_url('Home-es')})"
        f" · [GitHub repository]({REPO}) · [Stable / Estable v{release}]({REPO}/releases/tag/v{release})\n\n"
        "Source / Fuente: reviewed, versioned repository documentation. "
        "Please suggest changes via GitHub Issues or Discussions / Propón cambios mediante Issues o Discussions.\n"
    )
    validate(pages)
    return pages

def slugify(title: str) -> str:
    clean = re.sub(r"[^\w\s\-]", "", title.strip().lower(), flags=re.UNICODE)
    return re.sub(r"\s", "-", clean)

def anchors(text: str) -> set[str]:
    result = set(NAMED_ANCHOR.findall(text))
    counts: dict[str, int] = {}
    for title in HEADING.findall(text):
        base = slugify(title)
        n = counts.get(base, 0)
        counts[base] = n + 1
        result.add(base if n == 0 else f"{base}-{n}")
    return result

def validate(pages: dict[str, str]) -> None:
    available = {name[:-3]: body for name, body in pages.items()}
    for name, body in pages.items():
        for match in LINK.finditer(body):
            href = match.group(3)
            if href.startswith("#"):
                if unquote(href[1:]) not in anchors(body):
                    raise ValueError(f"Broken local anchor: {name}: {href}")
            elif href.startswith(WIKI):
                part, sep, fragment = href[len(WIKI):].partition("#")
                if not part:
                    continue
                page = unquote(part)
                if page not in available:
                    raise ValueError(f"Broken wiki link: {name}: {href}")
                if sep and unquote(fragment) not in anchors(available[page]):
                    raise ValueError(f"Broken wiki anchor: {name}: {href}")
    for slug, _, _, _, _ in PAIRS:
        for page, peer in [(slug, slug + "-es"), (slug + "-es", slug)]:
            if wiki_url(peer) not in available[page]:
                raise ValueError(f"Missing language switch: {page} -> {peer}")

def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Verify tracked output matches source; do not write.")
    parser.add_argument("--validate-development", action="store_true", help="Validate bilingual source links in memory; never generate stable pages.")
    args = parser.parse_args()
    if args.validate_development:
        if args.check:
            parser.error("--validate-development cannot be combined with --check")
        release = json.loads(MANIFEST.read_text(encoding="utf-8"))["version"]
        if not re.fullmatch(r"\d+\.\d+\.\d+(?:-[a-zA-Z0-9.]+)?", release):
            raise ValueError(f"Invalid manifest version: {release!r}")
        pages = build(release)
        print(f"Validated {len(pages)} bilingual page files for {release}; no Wiki files written.")
        return
    pages = build()
    if args.check:
        bad = [name for name, content in pages.items()
               if not (OUT / name).is_file() or (OUT / name).read_text(encoding="utf-8") != content]
        extra = sorted(path.name for path in OUT.glob("*.md") if path.name not in pages)
        if bad or extra:
            raise SystemExit(f"Wiki output differs: changed/missing={bad}, extra={extra}")
        print(f"Verified {len(pages)} files for stable GLM {version()}.")
    else:
        OUT.mkdir(parents=True, exist_ok=True)
        for name, content in pages.items():
            (OUT / name).write_text(content, encoding="utf-8", newline="\n")
        print(f"Generated {len(pages)} files in {OUT.relative_to(ROOT)} for stable GLM {version()}.")
        print("No files were deleted. No wiki changes were published.")

if __name__ == "__main__":
    main()
