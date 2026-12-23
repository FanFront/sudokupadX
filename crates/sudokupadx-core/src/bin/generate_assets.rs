//! Unified Rust offline puzzle asset generator.
//!
//! Reads `scripts/generator_manifest.json` and calls `sudokupadx_core::creator::generate_puzzle`
//! so offline build packs use the exact same Rust logic-first solver and generator
//! as the in-app WASM/Tauri creator.
use serde::Deserialize;
use serde_json::{json, Value};
use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use sudokupadx_core::creator::{generate_puzzle, CreateRequest};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Manifest {
    schema_version: u32,
    packs: Vec<Pack>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Pack {
    name: String,
    output_dir: String,
    recipes: Vec<CreateRequest>,
}

fn parse_args() -> (PathBuf, Option<String>) {
    let mut manifest = PathBuf::from("scripts/generator_manifest.json");
    let mut pack_filter: Option<String> = None;
    let mut args = env::args().skip(1);
    while let Some(arg) = args.next() {
        if arg == "--manifest" {
            if let Some(p) = args.next() {
                manifest = PathBuf::from(p);
            }
        } else if arg == "--pack" {
            pack_filter = args.next();
        }
    }
    (manifest, pack_filter)
}

fn write_json(path: &Path, value: &Value) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("mkdir {}: {}", parent.display(), e))?;
    }
    let body = serde_json::to_string_pretty(value)
        .map_err(|e| format!("serialize {}: {}", path.display(), e))?;
    fs::write(path, body + "\n").map_err(|e| format!("write {}: {}", path.display(), e))
}

fn count_givens(puzzle: &Value) -> usize {
    puzzle
        .get("cells")
        .and_then(|v| v.as_array())
        .map(|rows| {
            rows.iter()
                .filter_map(|row| row.as_array())
                .flatten()
                .filter(|cell| cell.get("value").and_then(|v| v.as_str()).is_some())
                .count()
        })
        .unwrap_or(0)
}

fn run_pack(pack: &Pack) -> Result<(), String> {
    let out_dir = Path::new(&pack.output_dir);
    fs::create_dir_all(out_dir).map_err(|e| format!("mkdir {}: {}", out_dir.display(), e))?;
    let mut catalog_entries: Vec<Value> = Vec::new();
    let mut validation_items: Vec<Value> = Vec::new();

    for recipe in &pack.recipes {
        let id = recipe.id.clone();
        let response = generate_puzzle(recipe.clone())
            .map_err(|e| format!("pack '{}' recipe '{}': {}", pack.name, id, e))?;
        let puzzle_file = out_dir.join(format!("{}.json", id));
        write_json(&puzzle_file, &response.puzzle)?;

        let title = response
            .puzzle
            .get("metadata")
            .and_then(|m| m.get("title"))
            .and_then(|v| v.as_str())
            .unwrap_or(&id)
            .to_string();
        let primary_variant = recipe
            .variants
            .first()
            .cloned()
            .unwrap_or_else(|| "classic".to_string());
        let givens = count_givens(&response.puzzle);

        catalog_entries.push(json!({
            "id": id,
            "title": title,
            "file": format!("{}/{}.json", pack.output_dir.trim_start_matches("public/"), id),
            "size": recipe.size,
            "tier": recipe.tier,
            "variant": primary_variant,
            "variants": recipe.variants,
            "generator": "rust-sudokupadx-core"
        }));
        validation_items.push(json!({
            "id": id,
            "variant": primary_variant,
            "rule": primary_variant,
            "size": recipe.size,
            "minimumTier": recipe.tier,
            "givens": givens,
            "variants": recipe.variants,
            "details": response.details
        }));
    }

    write_json(
        &out_dir.join("catalog-entries.json"),
        &json!({
            "engine": "rust-sudokupadx-core",
            "pack": pack.name,
            "items": catalog_entries
        }),
    )?;
    write_json(
        &out_dir.join("validation.json"),
        &json!({
            "engine": "rust-sudokupadx-core",
            "pack": pack.name,
            "count": validation_items.len(),
            "puzzles": validation_items
        }),
    )?;
    println!(
        "Rust generator completed pack '{}' ({} puzzles)",
        pack.name,
        pack.recipes.len()
    );
    Ok(())
}

fn main() {
    let (manifest_path, pack_filter) = parse_args();
    let raw = fs::read_to_string(&manifest_path)
        .unwrap_or_else(|e| panic!("failed to read {}: {}", manifest_path.display(), e));
    let manifest: Manifest = serde_json::from_str(&raw)
        .unwrap_or_else(|e| panic!("invalid manifest {}: {}", manifest_path.display(), e));
    if manifest.schema_version != 1 {
        panic!("unsupported generator manifest schemaVersion {}", manifest.schema_version);
    }

    let mut executed = 0usize;
    for pack in &manifest.packs {
        if let Some(ref target) = pack_filter {
            if &pack.name != target {
                continue;
            }
        }
        if let Err(err) = run_pack(pack) {
            eprintln!("error: {}", err);
            std::process::exit(1);
        }
        executed += 1;
    }
    if executed == 0 {
        eprintln!("No matching packs in {}", manifest_path.display());
        std::process::exit(1);
    }
}
