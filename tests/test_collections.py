"""Cross-zone and group targeting, without changing device ownership."""

from unittest import TestCase

from test_engine import e


class Collections(TestCase):
    def setUp(self):
        self.keys = [f"light.demo_{i}" for i in range(5)]
        self.cfg = e.initial(self.keys)
        self.cfg["zones"] = {
            "pool": dict(name="Pool", members=self.keys[:4]),
            "path": dict(name="Path", members=self.keys[3:]),
        }
        self.cfg["groups"] = {
            "one": dict(name="One", members=self.keys[:1]),
            "two": dict(name="Two", members=self.keys[1:]),
        }
        self.effect = self.cfg["effects"]["arrival"]
        self.scope = dict(zones=["pool"], groups=[])
        self.effect.update(all=False, scope=self.scope)
        self.state = {}
        e.session(self.state, self.cfg["effects"], "arrival", True, 0)

    def targets(self):
        e.validate(self.cfg)
        return [e.resolve(self.cfg, self.state, k, [], 5)["level"] for k in self.keys]

    def test_pool_and_groups(self):
        self.assertEqual(self.targets(), [75, 75, 75, 75, None])
        self.scope["groups"] = ["two"]
        self.assertEqual(self.targets(), [None, 75, 75, 75, None])
        self.scope["groups"] = ["one"]
        self.assertEqual(self.targets(), [75, None, None, None, None])
        self.scope["groups"].append("two")
        self.assertEqual(self.targets(), [75, 75, 75, 75, None])
        self.scope["zones"].append("path")
        self.assertEqual(self.targets(), [75] * 5)
        self.scope.update(zones=[], groups=["two"])
        self.assertEqual(self.targets(), [None, 75, 75, 75, 75])

    def test_dynamic_members_and_overrides(self):
        self.effect["targets"] = dict(zip(self.keys, [-1, 0, 20, 45, 95]))
        self.assertEqual(self.targets(), [None, 0, 20, 45, None])
        self.cfg["zones"]["pool"].update(name="Renamed", members=self.keys[3:])
        self.assertEqual(self.targets(), [None, None, None, 45, 95])
        self.cfg["zones"]["pool"]["members"] = []
        self.assertEqual(self.targets(), [None] * 5)

    def test_invalid_references(self):
        for scope in (
            dict(zones=[], groups=[]),
            dict(zones=["unknown"], groups=[]),
            dict(groups=["pool"], zones=[]),
        ):
            self.effect["scope"] = scope
            with self.assertRaises(ValueError):
                e.validate(self.cfg)
        self.effect["scope"] = self.scope
        self.cfg["groups"]["one"]["members"].append("light.unknown")
        with self.assertRaises(ValueError):
            e.validate(self.cfg)

    def test_hierarchy_nested_and_overlapping(self):
        self.cfg["zones"].update(
            garden=dict(name="Garden", members=[self.keys[0]]),
            lower=dict(name="Lower", members=[], parent="garden"),
        )
        self.cfg["zones"]["pool"]["parent"] = "lower"
        self.cfg["zones"]["path"]["parent"] = "garden"
        self.scope["zones"] = ["garden", "pool"]
        self.assertEqual(self.targets(), [75] * 5)
        self.assertEqual(e.targets(self.cfg, {"zone": "garden"}), self.keys)
        self.assertEqual(e.targets(self.cfg, {"zone": "garden", "group": "two"}), self.keys[1:])
        self.effect["application"] = dict(kind="night", elevation=-6, all=False,
                                          lights=[], zones=["lower"], groups=[])
        e.validate(self.cfg)
        self.assertTrue(e.application_required(self.cfg, self.effect, self.keys[0]))
        self.assertFalse(e.application_required(self.cfg, self.effect, self.keys[4]))
        self.effect.pop("application", None)
        self.cfg["zones"]["path"]["parent"] = ""
        self.assertEqual(self.targets(), [75, 75, 75, 75, None])

    def test_invalid_parent_and_cycle(self):
        for parent in ("unknown", "pool", None, []):
            self.cfg["zones"]["pool"]["parent"] = parent
            with self.assertRaises(ValueError):
                e.validate(self.cfg)
        self.cfg["zones"]["pool"]["parent"] = "path"
        self.cfg["zones"]["path"]["parent"] = "pool"
        with self.assertRaises(ValueError):
            e.validate(self.cfg)
        self.cfg["zones"]["path"]["parent"] = ""
        e.validate(self.cfg)
        self.assertEqual(e.collection_members(self.cfg, "zones", "path"), set(self.keys))

    def test_group_zone_links_are_dynamic_union(self):
        import json

        self.cfg["zones"]["garden"] = dict(name="Garden", members=[])
        self.cfg["zones"]["pool"]["parent"] = "garden"
        group = self.cfg["groups"]["one"]
        group.update(members=[self.keys[0]], zones=["garden", "pool", "path"])
        self.scope.update(zones=[], groups=["one"])
        self.assertEqual(self.targets(), [75] * 5)
        self.assertEqual(e.targets(self.cfg, {"group": "one"}), self.keys)
        self.assertEqual(e.targets(self.cfg, {"group": "one", "zone": "path"}), self.keys[3:])
        self.effect["application"] = dict(
            kind="night", elevation=-6, all=False, lights=[], zones=[], groups=["one"]
        )
        self.assertTrue(e.application_required(self.cfg, self.effect, self.keys[4]))
        self.cfg["zones"]["path"]["members"] = [self.keys[3]]
        self.assertFalse(e.application_required(self.cfg, self.effect, self.keys[4]))
        self.effect.pop("application")
        self.assertEqual(self.targets(), [75, 75, 75, 75, None])
        restored = e.validate(json.loads(json.dumps(self.cfg)))
        self.assertEqual(restored, self.cfg)
        self.assertFalse(any(light["live"] for light in restored["lights"].values()))

    def test_group_zone_invalid_references(self):
        group = self.cfg["groups"]["one"]
        for invalid in ("pool", None, ["missing"], ["pool", "pool"], [{}]):
            group["zones"] = invalid
            with self.assertRaises(ValueError):
                e.validate(self.cfg)
        group["zones"] = ["pool"]
        e.validate(self.cfg)
        del self.cfg["zones"]["pool"]
        self.scope["zones"] = ["path"]
        with self.assertRaises(ValueError):
            e.validate(self.cfg)
