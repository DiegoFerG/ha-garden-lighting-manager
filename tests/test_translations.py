"""Protect the English / Spanish translation contract."""
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "custom_components" / "global_lighting_manager"


def leaf_paths(obj, prefix=()):
    if isinstance(obj, dict):
        return {key for field, value in obj.items() for key in leaf_paths(value, (*prefix, field))}
    if not isinstance(obj, str) or not obj.strip():
        raise AssertionError(f"Empty or invalid translation at {prefix}")
    return {prefix}


class Translations(unittest.TestCase):
    def test_equal_keys_and_service_coverage(self):
        en = json.loads((ROOT / "translations/en.json").read_text())
        es = json.loads((ROOT / "translations/es.json").read_text())
        self.assertEqual(en, json.loads((ROOT / "strings.json").read_text()))
        self.assertEqual(leaf_paths(en), leaf_paths(es))
        services = set(re.findall(r"^([a-z_]+):$", (ROOT / "services.yaml").read_text(), re.M))
        self.assertEqual(services, set(en["services"]))
        for key in services:
            self.assertTrue(en["services"][key]["name"])
            self.assertTrue(es["services"][key]["description"])
