//! Verify every distributable puzzle package in the new native project.
//! This catches missing side quests and parser regressions before publishing.
use std::{fs,path::PathBuf};

#[test]
fn all_bundled_scl_packages_decode() {
    let root=PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../public/puzzles");
    let catalog=fs::read_to_string(root.join("catalog.json")).expect("catalog");
    let index:serde_json::Value=serde_json::from_str(&catalog).expect("catalog JSON");
    let entries=index["items"].as_array().expect("puzzle entries");
    assert_eq!(entries.len(),164,"137 bundled packages and 27 optional enemy links");
    assert_eq!(entries.iter().filter(|item|item["file"].is_string()).count(),137,
        "all offline SCL packages including Super Sudokoid 3 must stay intact");
    assert_eq!(entries.iter().filter(|item|item["remote"]==true).count(),27,
        "all 27 remote-only optional enemies must be enumerated");
    for item in entries {
        if item["remote"]==true {
            let id=item["id"].as_str().expect("enemy id");
            let url=item["url"].as_str().expect("enemy URL");
            assert!(id.starts_with("enemy-"));
            assert!(url.starts_with("https://sudokupad.app/sudokuvania/enemy-"));
            assert!(item["file"].is_null(),"remote enemies must not pretend to be bundled");
            continue;
        }
        let path=item["file"].as_str().expect("file");
        assert!(path.starts_with("puzzles/") && path.ends_with(".scl"));
        let file=root.join(path.trim_start_matches("puzzles/"));
        let packed=fs::read_to_string(&file)
            .unwrap_or_else(|e|panic!("{}: {e}",file.display()));
        let puzzle=sudokupadx_core::load(&packed)
            .unwrap_or_else(|e|panic!("{}: {e}",file.display()));
        assert!(puzzle.rows>0 && puzzle.cols>0);
        assert_eq!(puzzle.cells.len(),puzzle.rows*puzzle.cols);
        if item["id"]=="lineage-of-logic" {
            assert!(puzzle.rules.contains("prologue-empty-house") ||
                puzzle.sectors.iter().any(|sector|
                    sector.rules.contains("prologue-empty-house")),
                "original main map must link to the tutorial prologue");
        }
        if item["id"]=="super-sudokoid-3" {
            assert_eq!((puzzle.rows,puzzle.cols),(51,59));
            assert!(puzzle.sectors.iter().any(|sector|sector.rules.contains("gki2tzedpo")),
                "super-sudokoid-3 must link to Ruined Beyond sub-world");
        }
        if item["id"]=="super-linked-gki2tzedpo" {
            assert_eq!((puzzle.rows,puzzle.cols),(40,34));
            assert!(!puzzle.sectors.is_empty(),"sub-world sectors must be preserved");
            assert!(puzzle.foglight.as_ref().is_some_and(|v|!v.is_empty()),
                "sub-world must retain authored initial fog");
            assert!(!puzzle.triggers.is_empty(),
                "sub-world must retain authored dynamic fog triggers");
            assert!(puzzle.solution.is_some(),"sub-world solution missing");
            assert!(puzzle.sectors.iter().any(|sector|sector.rules.contains("yid2mll0q4")),
                "sub-world must link to Cornered in an Infinite Plane");
            let mut initial=vec![false;puzzle.cells.len()];
            for &index in puzzle.foglight.as_ref().unwrap() { initial[index]=true; }
            let session=sudokupadx_core::Session::new(puzzle.clone());
            assert_eq!(session.snapshot().visible,initial,
                "{} must start with exactly the source foglight cells",path);
        }
        if item["id"]=="prologue-empty-house" {
            assert_eq!((puzzle.rows,puzzle.cols),(15,15));
            assert!(!puzzle.sectors.is_empty(),"prologue sectors must be preserved");
            assert!(puzzle.foglight.as_ref().is_some_and(|v|!v.is_empty()),
                "prologue must retain authored initial fog");
            assert!(!puzzle.triggers.is_empty(),
                "prologue must retain authored dynamic fog triggers");
        }
        if item["kind"]=="main" {
            assert!(!puzzle.sectors.is_empty(),"{} sector grid missing",path);
            assert!(puzzle.foglight.as_ref().is_some_and(|v|!v.is_empty()));
            assert!(!puzzle.triggers.is_empty(),"{} triggers missing",path);
            assert!(puzzle.solution.is_some(),"{} solution missing",path);
            let mut initial=vec![false;puzzle.cells.len()];
            for &index in puzzle.foglight.as_ref().unwrap() { initial[index]=true; }
            let session=sudokupadx_core::Session::new(puzzle);
            assert_eq!(session.snapshot().visible,initial,
                "{} must start with exactly the source foglight cells",path);
        }
    }
    let locale=fs::read_to_string(root.join("locale-zh.json")).expect("locales");
    let translations:serde_json::Value=serde_json::from_str(&locale).unwrap();
    assert_eq!(translations.as_object().unwrap().len(),113);
}

#[test]
fn interlinked_original_compact_board_retains_eight_columns() {
    let packed=include_str!("../../../public/puzzles/new-k4995f3fx1.scl");
    let puzzle=sudokupadx_core::load(packed).expect("original Interlinked SCL");
    assert_eq!((puzzle.rows,puzzle.cols),(8,8));
    assert_eq!(puzzle.cells.len(),64);
    assert_eq!(puzzle.solution.as_ref().map(Vec::len),Some(64));
}
