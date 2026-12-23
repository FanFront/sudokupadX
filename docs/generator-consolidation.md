# Generator Consolidation & Data-Driven Adventure Hints

## 1. Unified Offline Generator Pipeline (Rust + Manifest)

Previously, SudokuPad X maintained two separate generation paths:
- `crates/sudokupadx-core/src/creator.rs` for the in-app Rust/WASM puzzle creator
- `scripts/generate_*.py` for build-time offline puzzle packs

The build pipeline is now consolidated around a shared recipe manifest:
- **`scripts/generator_manifest.json`** defines the offline pack recipes (`id`, `size`, `tier`, `variants`, `seed`, `attempts`) using the exact `CreateRequest` schema of `sudokupadx_core::creator`.
- **`crates/sudokupadx-core/src/bin/generate_assets.rs`** executes those recipes directly via `sudokupadx_core::creator::generate_puzzle` so build-time packs share the same solver and proof guarantees as the in-app creator.
- **`scripts/prepare_assets.py`** supports `--engine=auto|rust|python` (or `SUDOKUPADX_GENERATOR_ENGINE`):
  - `auto` (default): uses the Rust CLI for manifest-defined packs when `cargo` is available, and falls back to the Python generators when running in Python-only environments.
  - Cache fingerprinting now tracks `crates/sudokupadx-core/src/creator*.rs`, `crates/sudokupadx-core/src/bin/generate_assets.rs`, and `scripts/generator_manifest.json` alongside `scripts/*.py`.

```sh
# Run the Rust generator directly for a specific pack
cargo run --release -p sudokupadx-core --bin generate_assets -- --pack single-rule

# Or run full asset preparation with explicit engine selection
python3 scripts/prepare_assets.py --engine=rust --force
```

## 2. Data-Driven Adventure Hint Registry

`src/hints/rule-registry.js` replaces scattered puzzle-ID branches in `src/hints/adventure.js` with a declarative `ADVENTURE_HANDLERS` table grouped by execution phase (`pre_solve`, `post_candidates`, `map_rules`, `map_fallback`).

- Each handler declares `id`, `phase`, `kind` (`'typed'` vs `'legacy_adapter'`), `priority`, `ruleTypes`, `minTier`, and `supportsScope`.
- `describePuzzleHintProfile(puzzle, entryId)` inspects any puzzle to report whether it is fully data-driven or still relies on a legacy adapter, making incremental migration of older boss puzzles measurable.

## 3. Targeted Coach Mode

`src/hints/coach.js` adds two player-controlled coaching tools on top of the verified candidate/constraint engine:
- **Explain My Mistake (`diagnoseMistakes`)**: inspects visible placed digits, pencilmarks, typed variant constraints, and previously proven candidate domains to explain *why* a digit or candidate is wrong without spoiling the solution.
- **Region-Scoped Nudge (`resolveRegionScope` + `progress.scopeCells`)**: constrains `nextAdventureHint` to the player's chosen Box, Row, or Column and returns `region_stalled` cleanly when no direct deduction exists in that region.
