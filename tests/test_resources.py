"""Lovelace storage synchronization without a running HA."""
import sys
from pathlib import Path
from types import SimpleNamespace
from unittest import IsolatedAsyncioTestCase
from unittest.mock import AsyncMock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "custom_components" / "global_lighting_manager"))
from resources import PATH, sync_module  # noqa: E402

sys.path.pop(0)


class Resources(IsolatedAsyncioTestCase):
    async def test_sync(self):
        items = []
        resources = SimpleNamespace(
            async_get_info=AsyncMock(), async_items=lambda: items,
            async_update_item=AsyncMock(side_effect=lambda key, data: items[key].update(data)),
        )
        ll = SimpleNamespace(resources=resources, resource_mode="storage")
        await sync_module(ll, "new")
        for url in [PATH, PATH + "?x=a%20b&v=old#test", PATH + ".old", "https://host" + PATH]:
            items.append(dict(id=len(items), type="module", url=url))
        items.append(dict(id=4, type="css", url=PATH))
        ll.resource_mode = "yaml"
        await sync_module(ll, "new")
        resources.async_update_item.assert_not_called()
        ll.resource_mode = "storage"
        await sync_module(ll, "new")
        await sync_module(ll, "new")
        self.assertEqual(resources.async_update_item.await_count, 2)
        self.assertEqual(items[1]["url"], PATH + "?x=a%20b&v=new#test")
        await sync_module(ll, "old")
        self.assertEqual(items[0]["url"], PATH + "?v=old")

    async def test_migrate_legacy_module(self):
        old = "/garden_lighting_manager/glm-actions.js"
        item = dict(id=0, type="module", url=old + "?x=1&v=old#test")
        resources = SimpleNamespace(
            async_get_info=AsyncMock(), async_items=lambda: [item],
            async_update_item=AsyncMock(side_effect=lambda key, data: item.update(data)),
        )
        ll = SimpleNamespace(resources=resources, resource_mode="storage")
        await sync_module(ll, "new")
        self.assertEqual(item["url"], PATH + "?x=1&v=new#test")
        await sync_module(ll, "new")
        self.assertEqual(resources.async_update_item.await_count, 1)
