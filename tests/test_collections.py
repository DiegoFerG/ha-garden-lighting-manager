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
