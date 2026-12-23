#!/usr/bin/env python3
"""Build reproducible offline puzzle assets only when source code changes.

The frontend and its tests need the same generated JSON and lesson fixtures.
Use a fingerprint to avoid rebuilding them between npm prebuild/pretest.
The GitHub Actions cache persists these files across workflow runs.
Pass --force (or SUDOKUPADX_REGENERATE=1) for full regeneration.
Pass --engine=auto|rust|python (or SUDOKUPADX_GENERATOR_ENGINE) to control
whether manifest-covered variant packs use the unified Rust CLI generator
(`crates/sudokupadx-core/src/bin/generate_assets.rs`) or Python fallback.
"""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
STAMP = ROOT / "public/puzzles/.generator-fingerprint"
MANIFEST = ROOT / "scripts/generator_manifest.json"
REQUIRED = (
    "src/lesson-fixtures.js",
    "public/puzzles/generated/catalog-entries.json",
    "public/puzzles/generated/generated-adventure-1.json",
    "public/puzzles/variants/validation.json",
    "public/puzzles/variants/catalog-entries.json",
    "public/puzzles/batch9/validation.json",
    "public/puzzles/batch9/catalog-entries.json",
    "public/puzzles/single-rule/validation.json",
    "public/puzzles/single-rule/catalog-entries.json",
    "public/puzzles/advanced/validation.json",
    "public/puzzles/advanced/catalog-entries.json",
)
GENERATORS = (
    ("generate_adventure.py",),
    ("generate_variants.py",),
    ("generate_lessons.py",),
    ("generate_batch9.py",),
    ("generate_single_variants.py",),
    ("generate_advanced.py", "--workers", "4"),
)
RUST_MANIFEST_REPLACEMENTS = {
    "single-rule": "generate_single_variants.py",
    "advanced": "generate_advanced.py",
}


def load_manifest():
    if not MANIFEST.is_file():
        return {"schemaVersion": 1, "packs": []}
    return json.loads(MANIFEST.read_text(encoding="utf-8"))


def resolve_engine(argv=None):
    args = argv if argv is not None else sys.argv[1:]
    requested = os.getenv("SUDOKUPADX_GENERATOR_ENGINE", "auto").strip().lower()
    for arg in args:
        if arg.startswith("--engine="):
            requested = arg.split("=", 1)[1].strip().lower()
    if requested not in ("auto", "rust", "python"):
        raise ValueError(f"Unsupported generator engine: {requested}")
    has_cargo = shutil.which("cargo") is not None
    if requested == "rust" and not has_cargo:
        raise RuntimeError("--engine=rust requested, but 'cargo' was not found on PATH")
    if requested == "auto":
        return "rust" if (has_cargo and MANIFEST.is_file()) else "python"
    return requested


def fingerprint(engine="auto"):
    digest = hashlib.sha256()
    digest.update(f"engine:{engine}\0".encode("utf-8"))
    files = sorted((ROOT / "scripts").glob("*.py"))
    files += sorted((ROOT / "docs").glob("*.zh-CN.md"))
    if MANIFEST.is_file():
        files.append(MANIFEST)
    rust_creator = ROOT / "crates/sudokupadx-core/src"
    if rust_creator.is_dir():
        files += sorted(rust_creator.glob("creator*.rs"))
        files += sorted((rust_creator / "creator").glob("*.rs")) if (rust_creator / "creator").is_dir() else []
        rust_bin = rust_creator / "bin/generate_assets.rs"
        if rust_bin.is_file():
            files.append(rust_bin)
    for source in files:
        digest.update(str(source.relative_to(ROOT)).encode("utf-8"))
        digest.update(b"\0")
        digest.update(source.read_bytes())
        digest.update(b"\0")
    return digest.hexdigest()


def complete():
    if not all((ROOT / path).is_file() for path in REQUIRED):
        return False
    batch = ROOT / "public/puzzles/batch9"
    if not all((batch / f"generated-9x9-{i:03d}.json").is_file()
               for i in range(1, 101)):
        return False
    singles = ROOT / "public/puzzles/single-rule"
    if not all((singles / f"single-rule-lab-{kind}.json").is_file()
               for kind in ("killer", "kropki", "thermo",
                            "renban", "arrow", "whisper")):
        return False
    advanced = ROOT / "public/puzzles/advanced"
    return all((advanced / f"advanced-logic-{kind}-t3.json").is_file()
               for kind in ("killer", "kropki", "thermo", "renban"))


def main():
    engine = resolve_engine()
    expected = fingerprint(engine)
    force = "--force" in sys.argv[1:] or os.getenv("SUDOKUPADX_REGENERATE") == "1"
    if (not force and STAMP.is_file()
            and STAMP.read_text(encoding="utf-8").strip() == expected
            and complete()):
        print(f"Using generated offline puzzle asset cache (engine={engine})", flush=True)
        return
    # Never accept an incomplete generation as a cache hit.
    STAMP.unlink(missing_ok=True)
    rust_handled_scripts = set()
    if engine == "rust":
        manifest = load_manifest()
        pack_names = [pack["name"] for pack in manifest.get("packs", [])]
        if pack_names:
            print(f"Generating manifest packs via Rust CLI: {', '.join(pack_names)}", flush=True)
            subprocess.run(
                ("cargo", "run", "--release", "-p", "sudokupadx-core",
                 "--bin", "generate_assets", "--", "--manifest", str(MANIFEST)),
                cwd=ROOT,
                check=True,
            )
            for name in pack_names:
                if name in RUST_MANIFEST_REPLACEMENTS:
                    rust_handled_scripts.add(RUST_MANIFEST_REPLACEMENTS[name])
    for args in GENERATORS:
        if args[0] in rust_handled_scripts:
            continue
        print(f"Generating offline assets: {args[0]}", flush=True)
        subprocess.run((sys.executable, "-u", str(ROOT / "scripts" / args[0]),
                        *args[1:]), cwd=ROOT, check=True)
    if not complete():
        raise RuntimeError("Offline puzzle asset generation is incomplete")
    STAMP.write_text(expected + "\n", encoding="utf-8")
    print(f"Generated and certified offline puzzle assets (engine={engine})", flush=True)


if __name__ == "__main__":
    main()
