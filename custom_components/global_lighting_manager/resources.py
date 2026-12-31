"""Synchronize only existing, local Lovelace modules."""

import logging
from urllib.parse import quote, unquote_plus, urlsplit

_LOGGER = logging.getLogger(__name__)
PATH = "/global_lighting_manager/glm-actions.js"
LEGACY_PATH = "/garden_lighting_manager/glm-actions.js"


async def sync_module(lovelace, version):
    """Run once per integration setup. Never create or delete user resources."""
    if not lovelace or getattr(lovelace, "resource_mode", None) == "yaml":
        return
    resources = lovelace.resources
    if not hasattr(resources, "async_update_item"):
        return
    await resources.async_get_info()
    matches = []
    for item in resources.async_items():
        url = item.get("url", "")
        if item.get("type") != "module" or not url.startswith((PATH, LEGACY_PATH)):
            continue
        parts = urlsplit(url)
        if parts.path in (PATH, LEGACY_PATH):
            matches.append((item, parts))
    if len(matches) > 1:
        _LOGGER.warning("Multiple GLM dashboard resources found. Remove duplicates in Lovelace")
        # Do not rewrite a legacy URL into an already registered module.
        if any(parts.path == LEGACY_PATH for _, parts in matches):
            return
    for item, parts in matches:
        params = [p for p in parts.query.split("&") if p]
        version_arg = "v=" + quote(version, safe="")
        updated = []
        for param in params:
            if unquote_plus(param.partition("=")[0]) != "v":
                updated.append(param)
            elif version_arg not in updated:
                updated.append(version_arg)
        if version_arg not in updated:
            updated.append(version_arg)
        url = parts._replace(path=PATH, query="&".join(updated)).geturl()
        if url != item["url"]:
            await resources.async_update_item(item["id"], {"url": url})
