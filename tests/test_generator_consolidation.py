import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import prepare_assets  # noqa: E402


class GeneratorConsolidationTest(unittest.TestCase):
    def test_manifest_schema_and_non_clobbering_outputs(self):
        manifest = prepare_assets.load_manifest()
        self.assertEqual(manifest.get("schemaVersion"), 1)
        packs = manifest.get("packs", [])
        self.assertGreaterEqual(len(packs), 2)
        seen_ids = set()
        for pack in packs:
            self.assertIn("name", pack)
            self.assertTrue(
                pack.get("outputDir", "").startswith("public/puzzles/rust-packs/"),
                f"Rust pack must output under rust-packs/: {pack.get('outputDir')}",
            )
            self.assertTrue(pack.get("recipes"))
            for recipe in pack["recipes"]:
                rid = recipe["id"]
                self.assertNotIn(rid, seen_ids, f"duplicate recipe id: {rid}")
                seen_ids.add(rid)
                self.assertIn(recipe["size"], (4, 6, 9))
                self.assertGreaterEqual(recipe["tier"], 1)
                self.assertLessEqual(recipe["tier"], 4)
                self.assertIsInstance(recipe["variants"], list)

    def test_rust_cli_source_matches_creator_api_and_schema(self):
        rust_bin = ROOT / "crates/sudokupadx-core/src/bin/generate_assets.rs"
        self.assertTrue(rust_bin.is_file())
        source = rust_bin.read_text(encoding="utf-8")
        self.assertIn("sudokupadx_core::creator::{generate_puzzle, CreateRequest}", source)
        self.assertIn("scripts/generator_manifest.json", source)
        self.assertIn('"items": catalog_entries', source)
        self.assertIn('"variant": primary_variant', source)
        self.assertIn('"rule": primary_variant', source)

    def test_prepare_assets_engine_and_fingerprint(self):
        self.assertEqual(prepare_assets.resolve_engine([]), "python")
        self.assertEqual(prepare_assets.resolve_engine(["--engine=python"]), "python")
        fp_py = prepare_assets.fingerprint("python")
        fp_rs = prepare_assets.fingerprint("rust")
        self.assertEqual(len(fp_py), 64)
        self.assertNotEqual(fp_py, fp_rs)


if __name__ == "__main__":
    unittest.main()
