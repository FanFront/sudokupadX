//! Safe SudokuPad package loading and input state. No original SudokuPad runtime.
use serde::{Deserialize, Serialize};
use serde_json::Value;
mod adventure;
pub mod creator;
pub use adventure::{FogTrigger, Sector};
use adventure::{read_foglight,read_sectors,read_solution,read_triggers};

const MAX_INPUT_BYTES: usize = 8 * 1024 * 1024;
const MAX_SIDE: usize = 160;
const MAX_MARKS: usize = 12_000;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Cell {
    pub given: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Puzzle {
    pub key: String,
    pub title: String,
    pub author: String,
    pub rules: String,
    pub rows: usize,
    pub cols: usize,
    pub cells: Vec<Cell>,
    /// Exact constraint definitions bundled by the local Rust creator.
    #[serde(default, skip_serializing_if="Option::is_none")]
    pub hint_rules: Option<Vec<creator::Rule>>,
    /// Explicitly typed adventure constraints (metadata.hintConstraints).
    /// Untyped strokes, colors and author prose are never inferred as rules.
    #[serde(default, skip_serializing_if="Vec::is_empty")]
    pub hint_constraints: Vec<Value>,
    pub regions: Vec<Value>,
    pub lines: Vec<Value>,
    pub underlays: Vec<Value>,
    pub overlays: Vec<Value>,
    pub cages: Vec<Value>,
    pub arrows: Vec<Value>,
    pub sectors: Vec<Sector>,
    /// Generated adventure boss gates (data-only, validated in the UI).
    #[serde(default)]
    pub boss_gates: Vec<Value>,
    /// Generated chapter-local, correctness-triggered fog reveals.
    #[serde(default)]
    pub fog_rules: Vec<Value>,
    /// A generated boss's link to its map and seed.
    #[serde(default)]
    pub boss_link: Option<Value>,
    #[serde(skip)]
    pub foglight: Option<Vec<usize>>,
    #[serde(skip)]
    pub triggers: Vec<FogTrigger>,
    #[serde(skip)]
    pub solution: Option<Vec<Option<String>>>,
    #[serde(skip)]
    pub completion_text: Option<String>,
    pub warnings: Vec<String>,
}

fn as_text(v: &Value) -> Option<String> {
    match v {
        Value::String(s) if !s.is_empty() => Some(s.to_string()),
        Value::Number(n) => Some(n.to_string()),
        _ => None,
    }
}

fn stable_key(data: &str) -> String {
    let mut hash: u64 = 0xcbf29ce484222325;
    for &b in data.as_bytes() {
        hash = (hash ^ b as u64).wrapping_mul(0x100000001b3);
    }
    format!("fnv1a-{hash:016x}")
}

/// Convert only SudokuMaker's data-only compact syntax into JSON5. The
/// scanner respects quote/escape boundaries: neither puzzle text nor code is
/// evaluated. JavaScript array elisions become JSON nulls; t/f/n atoms become
/// true/false/null. Unknown token syntax is still rejected by JSON5.
fn normalize_compact(text: &str) -> String {
    let chars: Vec<char> = text.chars().collect();
    let mut output = String::with_capacity(text.len() + text.len() / 10);
    let mut quote: Option<char> = None;
    let mut escaped = false;
    let mut nesting = Vec::new();
    // Compact ce rows omit empty cell objects, including the last one.
    let mut compact_cells_depth = None;
    for (idx, &ch) in chars.iter().enumerate() {
        if let Some(current) = quote {
            output.push(ch);
            if escaped { escaped = false; }
            else if ch == '\\' { escaped = true; }
            else if ch == current { quote = None; }
            continue;
        }
        if ch == '\'' || ch == '"' {
            quote = Some(ch);
            output.push(ch);
            continue;
        }
        if ch == '[' || ch == '{' {
            if ch == '[' && nesting.as_slice() == ['{'] {
                if let Some(key) = output.trim_end().strip_suffix(':') {
                    let key = key.trim_end().rsplit(|c: char|
                        c == '{' || c == ',').next().unwrap_or("").trim();
                    if matches!(key, "ce" | "'ce'" | "\"ce\"") {
                        compact_cells_depth = Some(nesting.len() + 1);
                    }
                }
            }
            nesting.push(ch);
        }
        if ch == ']' || ch == '}' {
            if ch == ']' && nesting.last() == Some(&'[') {
                if compact_cells_depth.is_some_and(|depth| nesting.len() == depth + 1)
                    && output.trim_end().ends_with(',')
                {
                    output.push_str("null");
                }
                if compact_cells_depth == Some(nesting.len()) {
                    compact_cells_depth = None;
                }
            }
            nesting.pop();
        }
        if ch == ',' && nesting.last() == Some(&'[') {
            let previous = output.chars().rev().find(|c| !c.is_whitespace());
            if matches!(previous, Some('[' | ',')) {
                output.push_str("null");
            }
        }
        if matches!(ch, 't' | 'f' | 'n') {
            let before = output.chars().rev().find(|c| !c.is_whitespace());
            let after = chars[idx + 1..].iter().find(|c| !c.is_whitespace()).copied();
            if matches!(before, Some(':' | '[' | ','))
                && matches!(after, Some(',' | '}' | ']'))
            {
                output.push_str(match ch { 't' => "true", 'f' => "false", _ => "null" });
                continue;
            }
        }
        output.push(ch);
    }
    output
}

/// SudokuMaker also uses non-JSON unquoted color atoms like `c:#0` and
/// `stroke:ffffff`. Treat only the hexadecimal color forms as strings.
fn quote_compact_colors(text: &str) -> String {
    let chars: Vec<char> = text.chars().collect();
    let mut result = String::with_capacity(text.len() + text.len() / 20);
    let mut i = 0;
    let mut quote = None;
    let mut escaped = false;
    while i < chars.len() {
        let c = chars[i];
        if let Some(q) = quote {
            result.push(c);
            if escaped { escaped = false; }
            else if c == '\\' { escaped = true; }
            else if c == q { quote = None; }
            i += 1;
            continue;
        }
        if c == '\'' || c == '"' {
            quote = Some(c);
            result.push(c);
            i += 1;
            continue;
        }
        if c == ':' {
            let mut begin = i + 1;
            while begin < chars.len() && chars[begin].is_whitespace() { begin += 1; }
            let mut end = begin;
            if begin < chars.len() && chars[begin] == '#' {
                end += 1;
                while end < chars.len() && chars[end].is_ascii_hexdigit() { end += 1; }
                if end > begin + 1 {
                    result.push(':');
                    for ch in &chars[i + 1..begin] { result.push(*ch); }
                    result.push('\'');
                    for ch in &chars[begin..end] { result.push(*ch); }
                    result.push('\'');
                    i = end;
                    continue;
                }
            } else {
                while end < chars.len() && chars[end].is_ascii_hexdigit() { end += 1; }
                let word: String = chars[begin..end].iter().collect();
                if matches!(word.len(), 6 | 8) &&
                    word.chars().any(|ch| ch.is_ascii_alphabetic()) &&
                    (end == chars.len() || matches!(chars[end], ',' | '}' | ']' | ' ')) {
                    result.push(':');
                    for ch in &chars[i + 1..begin] { result.push(*ch); }
                    result.push('\'');
                    result.push_str(&word);
                    result.push('\'');
                    i = end;
                    continue;
                }
            }
        }
        result.push(c);
        i += 1;
    }
    result
}

fn marks(v: &Value, field: &str, alias: &str, warnings: &mut Vec<String>) -> Vec<Value> {
    let Some(array) = v.get(field).or_else(|| v.get(alias)).and_then(Value::as_array) else {
        return Vec::new();
    };
    if array.len() > MAX_MARKS {
        warnings.push(format!("{field}: only the first {MAX_MARKS} marks are displayed"));
    }
    array.iter().take(MAX_MARKS).map(|item| {
        let mut item = item.clone();
        if let Some(map) = item.as_object_mut() {
            let field_aliases = if field == "lines" {
                &[("wp", "wayPoints"), ("c", "color"), ("th", "thickness"),
                  ("r", "rounded")][..]
            } else if matches!(field, "overlays" | "underlays") {
                // PuzzleZipper uses c1/c2 for border/fill, and r for
                // rounded shapes (including thermometer bulbs). Keep
                // explicit long names ahead of compact and legacy aliases.
                &[("ct", "center"), ("w", "width"), ("h", "height"),
                  ("te", "text"), ("fs", "fontSize"), ("c1", "borderColor"),
                  ("c2", "backgroundColor"), ("r", "rounded"),
                  ("c", "backgroundColor"), ("bc", "borderColor"),
                  ("bs", "borderSize")][..]
            } else {
                &[("ct", "center"), ("w", "width"), ("h", "height"),
                  ("te", "text"), ("fs", "fontSize"), ("c", "backgroundColor"),
                  ("bc", "borderColor"), ("bs", "borderSize")][..]
            };
            for &(short, long) in field_aliases {
                if !map.contains_key(long) {
                    if let Some(value) = map.get(short).cloned() {
                        map.insert(long.to_owned(), value);
                    }
                }
            }
            // Compact paint values can omit the CSS #, or use #0/#F.
            for field in ["color", "borderColor", "backgroundColor", "textColor",
                          "stroke", "fill", "outlineC", "fontC"] {
                if let Some(value) = map.get_mut(field) {
                    if let Some(raw) = as_text(value) {
                        let css = if raw.eq_ignore_ascii_case("#f") {
                            Some("#ffffff".to_owned())
                        } else if raw == "#0" {
                            Some("#000000".to_owned())
                        } else if matches!(raw.len(), 6 | 8)
                            && raw.bytes().all(|b| b.is_ascii_hexdigit())
                        {
                            Some(format!("#{raw}"))
                        } else { None };
                        if let Some(css) = css { *value = Value::String(css); }
                    }
                }
            }
        }
        item
    }).collect()
}

const LINEAGE_KEY: &str = "fnv1a-67182433ced04d65";
const DESPAIR_KEY: &str = "fnv1a-5c6daa6106a9c478";

// Only the fingerprint-pinned 40x50 edition. The Hall (R13C13..R21C21)
// has 21 '?' slots. Its 60 authored answers, ordinary 3x3 boxes and the
// inverted single-cell arrow R16C18 != R17C19 resolve them by singles.
// Work on a copy and never publish a partial or ambiguous completion.
fn complete_despair_hall(solution: &mut [Option<String>]) {
    let index = |k: usize| 612 + k / 9 * 50 + k % 9;
    let mut grid = [0u8; 81];
    for (k, digit) in grid.iter_mut().enumerate() {
        if let Some(value) = solution[index(k)].as_deref() {
            let Ok(n @ 1..=9) = value.parse::<u8>() else { return };
            *digit = n;
        }
    }
    let peers = |a: usize, b: usize| {
        a != b && (a / 9 == b / 9 || a % 9 == b % 9 ||
            (a / 27 == b / 27 && a % 9 / 3 == b % 9 / 3) ||
            matches!((a, b), (32, 42) | (42, 32)))
    };
    loop {
        let mut changed = false;
        for k in 0..81 {
            let mut allowed = 0b11_1111_1110u16;
            for (j, &d) in grid.iter().enumerate() {
                if peers(k, j) { allowed &= !(1 << d); }
            }
            if allowed == 0 { return; }
            if grid[k] != 0 {
                if allowed & (1 << grid[k]) == 0 { return; }
            } else if allowed.is_power_of_two() {
                grid[k] = allowed.trailing_zeros() as u8;
                changed = true;
            }
        }
        if !changed { break; }
    }
    if grid.contains(&0) { return; }
    for (k, digit) in grid.iter().enumerate() {
        solution[index(k)].get_or_insert_with(|| digit.to_string());
    }
}

/// Curated constraint sidecars are pinned to the *exact* original SCL
/// package bytes. An arbitrary imported puzzle, even with the same id, must
/// never silently inherit mathematical rules from an unrelated game.
fn bundled_legacy_hint_constraints(input: &str, root: &Value,
    rows: usize, cols: usize) -> Vec<Value> {
    if !input.starts_with("scl") { return Vec::new(); }
    let json = match stable_key(input).as_str() {
        "fnv1a-efc7dbd181abc1af" =>
            include_str!("../../../public/puzzles/hint-constraints/boss-boss-hot-cuisine.json"),
        "fnv1a-5648fe98fb64ffde" =>
            include_str!("../../../public/puzzles/hint-constraints/super-linked-hf8r43jwsj.json"),
        "fnv1a-f44ba986b202c0c7" =>
            include_str!("../../../public/puzzles/hint-constraints/super-linked-7asln8p2u1.json"),
        "fnv1a-b1ce9a8843169174" =>
            include_str!("../../../public/puzzles/hint-constraints/boss-boss-the-witching-hour.json"),
        "fnv1a-4857a6ec0c3c80fd" =>
            include_str!("../../../public/puzzles/hint-constraints/boss-boss-saving-grace.json"),
        "fnv1a-7b1e668761426f7b" =>
            include_str!("../../../public/puzzles/hint-constraints/boss-boss-a-nights-tale.json"),
        "fnv1a-5265170c0994eaed" =>
            include_str!("../../../public/puzzles/hint-constraints/boss-boss-bone-constrictor.json"),
        "fnv1a-56aae5532040c272" =>
            include_str!("../../../public/puzzles/hint-constraints/boss-84lyno986x.json"),
        "fnv1a-13cc46ae37dc7a83" =>
            include_str!("../../../public/puzzles/hint-constraints/boss-mtrhhm8g95.json"),
        "fnv1a-3978ba5bc5991dfe" =>
            include_str!("../../../public/puzzles/hint-constraints/super-linked-bpij5pdi3x.json"),
        "fnv1a-5f44f1a69fdf201b" =>
            include_str!("../../../public/puzzles/hint-constraints/super-linked-gidcd5jrz7.json"),
        "fnv1a-53189b893231c7e6" =>
            include_str!("../../../public/puzzles/hint-constraints/super-linked-dxr2zdfldv.json"),
        "fnv1a-97653be507551931" =>
            include_str!("../../../public/puzzles/hint-constraints/super-linked-64c4lkb5ss.json"),
        "fnv1a-86e2b9c3db8efd6a" =>
            include_str!("../../../public/puzzles/hint-constraints/boss-boss-clones-quad.json"),
        "fnv1a-7b72d4def873ac16" =>
            include_str!("../../../public/puzzles/hint-constraints/boss-boss-big-little-lines.json"),
        "fnv1a-c894bb588eca75d6" =>
            include_str!("../../../public/puzzles/hint-constraints/boss-boss-in10sity.json"),
        "fnv1a-4f09961581c9339c" =>
            include_str!("../../../public/puzzles/hint-constraints/boss-boss-fantasy-footwork.json"),
        "fnv1a-fe38f155f7c783a5" =>
            include_str!("../../../public/puzzles/hint-constraints/boss-xu2ai5oymi.json"),
        "fnv1a-46fdc9ce09d94535" =>
            include_str!("../../../public/puzzles/hint-constraints/boss-qs2zx7uynr.json"),
        "fnv1a-fc95fcd34dc16df3" =>
            include_str!("../../../public/puzzles/hint-constraints/boss-vmp8mhugbr.json"),
        "fnv1a-44b235114a140290" =>
            include_str!("../../../public/puzzles/hint-constraints/super-linked-u6cj0y3fzy.json"),
        "fnv1a-801b8045a51bb360" =>
            include_str!("../../../public/puzzles/hint-constraints/boss-ofvhfxebg3.json"),
        DESPAIR_KEY =>
            include_str!("../../../public/puzzles/hint-constraints/digits-of-despair.json"),
        LINEAGE_KEY =>
            include_str!("../../../public/puzzles/hint-constraints/lineage-of-logic.json"),
        "fnv1a-b9af8139af00db7a" =>
            include_str!("../../../public/puzzles/hint-constraints/super-sudokoid-1.json"),
        "fnv1a-20d4c9b9de5cbb80" =>
            include_str!("../../../public/puzzles/hint-constraints/super-sudokoid-2.json"),
        "fnv1a-bc4c15c770da3e75" =>
            include_str!("../../../public/puzzles/hint-constraints/super-linked-hfyjv8jqr5.json"),
        "fnv1a-5dfb43927e90e7d6" =>
            include_str!("../../../public/puzzles/hint-constraints/boss-6cn54q09sv.json"),
        "fnv1a-28e181ec2a25805c" =>
            include_str!("../../../public/puzzles/hint-constraints/boss-frudzw3n73.json"),
        "fnv1a-38bc290f58fba96b" =>
            include_str!("../../../public/puzzles/hint-constraints/boss-ny34cxleh8.json"),
        "fnv1a-d1df3d38b8c72135" =>
            include_str!("../../../public/puzzles/hint-constraints/super-linked-1hh6q5xl6l.json"),
        "fnv1a-d4147a53480d6305" =>
            include_str!("../../../public/puzzles/hint-constraints/super-linked-qfnpbofkiq.json"),
        "fnv1a-8136a622130a7bb6" =>
            include_str!("../../../public/puzzles/hint-constraints/super-linked-70qpd43i45.json"),
        "fnv1a-eb69e130736ace1b" =>
            include_str!("../../../public/puzzles/hint-constraints/super-linked-f4c9vuptqj.json"),
        "fnv1a-ada1b832691b6c20" =>
            include_str!("../../../public/puzzles/hint-constraints/super-linked-gnp7aga2sx.json"),
        "fnv1a-9648ba2e2d389e0a" =>
            include_str!("../../../public/puzzles/hint-constraints/super-linked-swxudk82v1.json"),
        "fnv1a-d782461116066084" =>
            include_str!("../../../public/puzzles/hint-constraints/super-linked-kt6bb0wm0k.json"),
        "fnv1a-ed89cd7b91270cb2" =>
            include_str!("../../../public/puzzles/hint-constraints/super-linked-lzer9x4edb.json"),
        "fnv1a-dd3495d2df50012c" =>
            include_str!("../../../public/puzzles/hint-constraints/super-linked-jo12qmyc5v.json"),
        "fnv1a-39b08d6fbcbaaf76" =>
            include_str!("../../../public/puzzles/hint-constraints/super-linked-80kqa7jo0h.json"),
        "fnv1a-56f573337ad0d792" =>
            include_str!("../../../public/puzzles/hint-constraints/super-linked-y4o6cjk9ao.json"),
        "fnv1a-f9c8af8773059f24" =>
            include_str!("../../../public/puzzles/hint-constraints/super-linked-vaz2rx345r.json"),
        "fnv1a-03fad5be5e1f00a0" =>
            include_str!("../../../public/puzzles/hint-constraints/super-linked-n4c0dem40c.json"),
        "fnv1a-a8773972fcb86a1c" =>
            include_str!("../../../public/puzzles/hint-constraints/super-linked-dz1iu0r3tl.json"),
        _ => return Vec::new(),
    };
    let Ok(manifest) = serde_json::from_str::<Value>(json) else {
        return Vec::new();
    };
    let fingerprint = stable_key(input);
    if manifest.get("sourceFingerprint").and_then(Value::as_str)
            != Some(fingerprint.as_str()) ||
       manifest.get("sourcePuzzleId").and_then(Value::as_str)
            != root.get("id").and_then(Value::as_str) ||
       manifest.get("sourceDimensions") !=
            Some(&serde_json::json!([rows,cols])) ||
       manifest.get("schemaVersion").and_then(Value::as_u64) != Some(1) {
        return Vec::new();
    }
    manifest.get("constraints").and_then(Value::as_array)
        .map(|rules|rules.iter().take(4000).cloned().collect())
        .unwrap_or_default()
}

/// Accept raw JSON, JSON5-compatible SudokuMaker compact literals, or
/// SudokuPad's `scl` + LZ-String Base64. Never eval third-party strings.
pub fn load(input: &str) -> Result<Puzzle, String> {
    let input = input.trim().trim_start_matches('\u{feff}');
    if input.is_empty() {
        return Err("Empty puzzle. Import a .scl or .json file.".into());
    }
    if input.len() > MAX_INPUT_BYTES {
        return Err("Puzzle file is too large (8 MiB limit).".into());
    }
    let decoded = if let Some(payload) = input.strip_prefix("scl") {
        if payload.is_empty() || !payload.bytes().all(|b|
            b.is_ascii_alphanumeric() || b == b'+' || b == b'/' || b == b'=')
        {
            return Err("Invalid SudokuPad SCL Base64 alphabet.".into());
        }
        let utf16 = lz_str::decompress_from_base64(payload)
            .ok_or_else(|| "SCL LZ-String decompression failed.".to_string())?;
        String::from_utf16(&utf16)
            .map_err(|_| "SCL payload is not valid UTF-16.".to_string())?
    } else {
        input.to_string()
    };
    if decoded.len() > MAX_INPUT_BYTES * 4 {
        return Err("Decompressed puzzle exceeds size limit.".into());
    }
    let root: Value = match serde_json::from_str(&decoded) {
        Ok(puzzle) => puzzle,
        Err(_) => {
            // JSON5 accepts unquoted keys and single-quoted strings without
            // evaluating arbitrary third-party JavaScript expressions.
            json5::from_str(&quote_compact_colors(&normalize_compact(&decoded))).map_err(
                |err| format!("Unsupported puzzle JSON or compact literal: {err}")
            )?
        }
    };

    let matrix = root.get("cells").or_else(|| root.get("ce")).and_then(Value::as_array)
        .ok_or_else(|| "Missing cells[][] array.".to_string())?;
    let rows = matrix.len();
    let cols = matrix.iter()
        .filter_map(Value::as_array).map(Vec::len).max().unwrap_or(0);
    if rows == 0 || cols == 0 || rows > MAX_SIDE || cols > MAX_SIDE
        || rows.saturating_mul(cols) > MAX_SIDE * MAX_SIDE
    {
        return Err(format!("Unsupported board dimensions: {rows} × {cols}."));
    }
    // These two exact maps use literal zero for clues, hidden grids and
    // scripted doors. In ordinary Sudoku a zero continues to mean empty.
    let despair = rows == 40 && cols == 50 && stable_key(input) == DESPAIR_KEY;
    let literal_zero = despair || (rows == 50 && cols == 50 && stable_key(input) == LINEAGE_KEY);
    let mut cells = Vec::with_capacity(rows * cols);
    for row in matrix {
        let entries = row.as_array()
            .ok_or_else(|| "Each cells row must be an array.".to_string())?;
        for col in 0..cols {
            let value = entries.get(col).and_then(|cell| {
                if cell.is_object() { cell.get("value").or_else(|| cell.get("v")).and_then(as_text) }
                else { as_text(cell) }
            }).filter(|v| (literal_zero || v != "0") && v != ".");
            cells.push(Cell { given: value });
        }
    }
    let meta = root.get("metadata").or_else(|| root.get("md")).unwrap_or(&Value::Null);
    let title = meta.get("title").or_else(|| meta.get("t")).and_then(Value::as_str)
        .or_else(|| root.get("title").or_else(|| root.get("t")).and_then(Value::as_str))
        .unwrap_or("Imported puzzle").to_owned();
    let author = meta.get("author").and_then(Value::as_str).unwrap_or("").to_owned();
    let rules = meta.get("rules").and_then(Value::as_str).unwrap_or("").to_owned();
    let mut warnings = Vec::new();
    let foglight = read_foglight(&root, rows, cols);
    let triggers = read_triggers(&root, rows, cols);
    let sectors = read_sectors(meta, rows, cols);
    let mut solution = read_solution(meta, rows, cols)
        .or_else(|| read_solution(&root, rows, cols));
    if literal_zero {
        if let (Some(values), Some(raw)) = (&mut solution, meta["solution"].as_str()) {
            for (slot, ch) in values.iter_mut().zip(raw.chars()) {
                if ch == '0' { *slot = Some("0".to_owned()); }
            }
            if despair { complete_despair_hall(values); }
        }
    }
    let script = root.get("triggereffect").or_else(|| root.get("te"));
    if script.is_some_and(|items| items.as_array()
        .map_or(true, |items| items.len() != triggers.len())) {
        warnings.push("Some unsupported scripted trigger types were ignored.".into());
    }
    if foglight.is_some() {
        if solution.as_ref().map_or(true, |s| !s.iter().any(Option::is_some)) {
            warnings.push("Fog starts correctly, but automatic reveals need a valid solution.".into());
        }
        // Foglight alone does not identify a reveal policy. Do not synthesize
        // neighborhood rules for an imported puzzle whose authored trigger
        // encoding has not been recognized.
    }
    if root.get("fogofwar").is_some() && foglight.is_none() {
        warnings.push("Unsupported fog-of-war variant (not foglight).".into());
    }
    if root.get("arrows").is_some() || root.get("thermos").is_some() {
        warnings.push("Some variant constraints are not yet drawn or validated.".into());
    }
    let key = root.get("id").and_then(as_text).unwrap_or_else(|| stable_key(&decoded));
    let hint_rules=meta.get("solverRules")
        .and_then(|v|serde_json::from_value::<Vec<creator::Rule>>(v.clone()).ok())
        .or_else(||{
            // Older locally generated *classic* puzzles have no extra rules.
            // Do not infer variants from their visual strokes or descriptions.
            if meta.get("variantFamily").and_then(Value::as_str)==Some("personal-created")
                && meta.get("variantTypes").and_then(Value::as_array)
                    .is_some_and(Vec::is_empty) {Some(Vec::new())} else {None}
        });
    let mut hint_constraints: Vec<Value> = meta.get("hintConstraints")
        .or_else(||root.get("hintConstraints"))
        .and_then(Value::as_array)
        .map(|rules|rules.iter().take(4000).cloned().collect())
        .unwrap_or_default();
    hint_constraints.extend(bundled_legacy_hint_constraints(input, &root, rows, cols));
    // These are *semantic booleans* authored by SudokuMaker, not
    // interpretations of the artwork. Imported standalone nine-by-nine
    // puzzles can safely inherit global chess constraints when declared.
    if rows==cols && [4,6,9].contains(&rows) {
        for (field,kind) in [
            ("antiknight","anti_knight"),
            ("antiking","anti_king"),
        ] {
            if meta.get(field).and_then(Value::as_bool)==Some(true)
                && !hint_constraints.iter().any(|r|
                    r.get("type").and_then(Value::as_str)==Some(kind)) {
                hint_constraints.push(serde_json::json!({
                    "type":kind,
                    "cells":(0..rows*cols).collect::<Vec<usize>>(),
                    "sourceKind":format!("metadata.{field}")
                }));
            }
        }
    }
    Ok(Puzzle {
        key, title, author, rules, rows, cols, cells, hint_rules, hint_constraints,
        regions: marks(&root, "regions", "re", &mut warnings),
        lines: marks(&root, "lines", "l", &mut warnings),
        underlays: marks(&root, "underlays", "u", &mut warnings),
        overlays: marks(&root, "overlays", "o", &mut warnings),
        cages: marks(&root, "cages", "ca", &mut warnings),
        arrows: marks(&root, "arrows", "a", &mut warnings),
        sectors,
        boss_gates: meta.get("bossGates").and_then(Value::as_array)
            .map(|gates| gates.iter().take(32).cloned().collect()).unwrap_or_default(),
        fog_rules: meta.get("generatedFogRules").and_then(Value::as_array)
            .map(|rules| rules.iter().take(1500).cloned().collect()).unwrap_or_default(),
        boss_link: meta.get("bossLink").cloned(),
        foglight, triggers, solution,
        completion_text: meta.get("msgcorrect").and_then(Value::as_str).map(str::to_owned),
        warnings,
    })
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InputCell {
    pub value: Option<String>,
    #[serde(default)]
    pub corner: Vec<String>,
    #[serde(default)]
    pub center: Vec<String>,
    pub color: Option<String>,
}

/// An atomic, validated pencil replacement with an optional large digit.
/// Existing quick-note callers omit `value`, preserving the current digit.
#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PencilUpdate {
    pub index: usize,
    pub corner: Vec<String>,
    pub center: Vec<String>,
    #[serde(default)]
    pub value: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    pub cells: Vec<InputCell>,
    pub can_undo: bool,
    pub can_redo: bool,
    pub visible: Vec<bool>,
    pub solved: bool,
    pub completion: Option<String>,
}

/// A manual correctness check reports counts, never solution values or positions.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProgressCheck {
    pub has_solution: bool,
    pub checked: usize,
    pub unverifiable: usize,
    pub mistakes: usize,
}

#[derive(Clone, Debug, Serialize)]
pub struct ChangedCell {
    pub index: usize,
    pub cell: InputCell,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EditResult {
    pub index: usize,
    pub cell: InputCell,
    /// All cells changed by this edit, including bulk edits and undo/redo.
    pub changes: Vec<ChangedCell>,
    pub can_undo: bool,
    pub can_redo: bool,
    pub visible: Vec<bool>,
    pub solved: bool,
    pub completion: Option<String>,
}

#[derive(Clone, Debug)]
struct CellChange {
    index: usize,
    before: InputCell,
    after: InputCell,
}

#[derive(Clone, Debug)]
struct Edit {
    changes: Vec<CellChange>,
}

pub struct Session {
    pub puzzle: Puzzle,
    cells: Vec<InputCell>,
    undo: Vec<Edit>,
    redo: Vec<Edit>,
    visible: Vec<bool>,
}

fn valid_symbol(s: &str) -> bool {
    s.chars().count() == 1 && s.chars().all(|c|
        c.is_ascii_digit() || c.is_ascii_uppercase())
}
fn valid_color(s: &str) -> bool {
    matches!(s, "#f8cd75" | "#a9d9a1" | "#9fcbff" | "#e9b0d6" | "#bfb5fa")
}
fn toggle(list: &mut Vec<String>, value: &str) {
    if let Some(pos) = list.iter().position(|item| item == value) {
        list.remove(pos);
    } else if list.len() < 26 {
        list.push(value.to_owned());
        list.sort();
    }
}

impl Session {
    pub fn new(puzzle: Puzzle) -> Self {
        let cells = vec![InputCell::default(); puzzle.cells.len()];
        let mut session = Self { puzzle, cells, undo: Vec::new(), redo: Vec::new(), visible: Vec::new() };
        session.refresh_fog();
        session
    }
    fn correct(&self, index: usize) -> bool {
        let Some(solution) = &self.puzzle.solution else { return false };
        let Some(Some(expected)) = solution.get(index) else { return false };
        self.puzzle.cells[index].given.as_ref()
            .or(self.cells[index].value.as_ref()) == Some(expected)
    }
    fn solved(&self) -> bool {
        self.puzzle.solution.as_ref().is_some_and(|solution|
            solution.iter().enumerate().all(|(index,s)| s.is_none() || self.correct(index))
        )
    }
    fn completion(&self) -> Option<String> {
        if self.solved() { self.puzzle.completion_text.clone() } else { None }
    }
    /// Compare only player-placed large digits against known solution entries.
    /// Givens and candidate notes are not checked. The state and fog do not change.
    pub fn check_progress(&self) -> ProgressCheck {
        let solution = self.puzzle.solution.as_ref();
        let mut result = ProgressCheck {
            has_solution: solution.is_some_and(|s| s.iter().any(Option::is_some)),
            checked: 0, unverifiable: 0, mistakes: 0,
        };
        for (index, cell) in self.cells.iter().enumerate() {
            if self.puzzle.cells[index].given.is_some() { continue; }
            let Some(entered) = cell.value.as_ref() else { continue; };
            let expected = solution.and_then(|s| s.get(index)).and_then(Option::as_ref);
            if let Some(expected) = expected {
                result.checked += 1;
                if entered != expected { result.mistakes += 1; }
            } else {
                result.unverifiable += 1;
            }
        }
        result
    }
    fn refresh_fog(&mut self) {
        if let Some(initial) = &self.puzzle.foglight {
            let mut visible = vec![false; self.cells.len()];
            for &index in initial { if index < visible.len() { visible[index] = true; } }
            for trigger in &self.puzzle.triggers {
                // Immutable givens cannot fire player-entry reveal events by themselves.
                // Mixed trigger sets still require every referenced cell to be correct.
                if trigger.all_correct.iter().any(|&index| self.puzzle.cells[index].given.is_none())
                    && trigger.all_correct.iter().all(|&index| self.correct(index)) {
                    for &index in &trigger.reveals {
                        if index < visible.len() { visible[index] = true; }
                    }
                }
            }
            self.visible = visible;
        } else {
            self.visible = vec![true; self.cells.len()];
        }
    }
    /// Capture a read-only, immutable snapshot for an off-thread hint solve.
    pub fn hint_input(&self) -> Result<(usize,Vec<u8>,Vec<creator::Rule>,Vec<Vec<u8>>),String> {
        self.hint_input_for_mode(false)
    }
    /// Capture a hint snapshot; when `trust_notes` is true, read ONLY center
    /// notes so intentionally partial Snyder corner marks never act as domains.
    pub fn hint_input_for_mode(&self,trust_notes:bool) -> Result<(usize,Vec<u8>,Vec<creator::Rule>,Vec<Vec<u8>>),String> {
        let n=self.puzzle.rows;
        if self.puzzle.cols!=n || !matches!(n,4|6|9) {
            return Err("提示只适用于标准 4×4、6×6、9×9 棋盘".into());
        }
        let rules=self.puzzle.hint_rules.clone().ok_or_else(||
            "本题缺少可验证的变体规则数据，不能保证提示正确。请使用由本机生成器生成的题目。".to_owned())?;
        // In a future fogged authoring format the visible-given distinction
        // must be modelled, rather than revealing hidden original givens.
        if self.visible.iter().any(|&visible|!visible) {
            return Err("暂不对战争迷雾题目提供可能泄露隐藏线索的提示".into());
        }
        let grid=self.puzzle.cells.iter().zip(&self.cells).map(|(given,played)| {
            let digit=given.given.as_ref().or(played.value.as_ref());
            match digit {
                None=>Ok(0),
                Some(value)=>value.parse::<u8>().ok()
                    .filter(|&d|d>=1&&d<=n as u8)
                    .ok_or_else(||"当前棋盘含有非数字内容，无法使用数独提示".to_owned()),
            }
        }).collect::<Result<Vec<_>,_>>()?;
        // In non-trust mode, center notes (or fallback corner notes) only skip
        // duplicate hints. In trust_notes mode, only center notes define domains.
        let notes=self.cells.iter().enumerate().map(|(i,played)|{
            if grid[i]!=0{return Vec::new();}
            let marks=if trust_notes || !played.center.is_empty(){&played.center}else{&played.corner};
            let mut digits=marks.iter().filter_map(|mark|
                mark.parse::<u8>().ok().filter(|&digit|digit>=1&&digit<=n as u8)
            ).collect::<Vec<_>>();
            digits.sort_unstable();
            digits.dedup();
            digits
        }).collect::<Vec<_>>();
        Ok((n,grid,rules,notes))
    }
    pub fn snapshot(&self) -> Snapshot {
        Snapshot {
            cells: self.cells.clone(),
            can_undo: !self.undo.is_empty(),
            can_redo: !self.redo.is_empty(),
            visible: self.visible.clone(),
            solved: self.solved(),
            completion: self.completion(),
        }
    }
    fn result(&self, index: usize, indices: &[usize]) -> EditResult {
        EditResult {
            index,
            cell: self.cells[index].clone(),
            changes: indices.iter().map(|&index| ChangedCell {
                index, cell: self.cells[index].clone()
            }).collect(),
            can_undo: !self.undo.is_empty(),
            can_redo: !self.redo.is_empty(),
            visible: self.visible.clone(),
            solved: self.solved(),
            completion: self.completion(),
        }
    }
    /// Saved input is validated; given cells remain immutable on restoration.
    pub fn restore(&mut self, cells: Vec<InputCell>) -> Result<Snapshot, String> {
        if cells.len() != self.cells.len() {
            return Err("Save has different board dimensions.".into());
        }
        for (index, value) in cells.iter().enumerate() {
            // All visible givens may carry player pencil marks/colour.
            // For non-fog puzzles they must not carry a player large value;
            // in fog puzzles a digit entered while hidden survives a reveal.
            // In both cases the authored given remains authoritative.
            if self.puzzle.cells[index].given.is_some()
                && self.puzzle.foglight.is_none()
                && value.value.is_some()
            {
                return Err("Save tried to overwrite a given digit.".into());
            }
            if value.value.as_deref().is_some_and(|s| !valid_symbol(s))
                || value.corner.len() > 26 || value.center.len() > 26
                || value.corner.iter().any(|s| !valid_symbol(s))
                || value.center.iter().any(|s| !valid_symbol(s))
                || value.color.as_deref().is_some_and(|s| !valid_color(s))
            {
                return Err("Save contains invalid marks.".into());
            }
        }
        self.cells = cells;
        self.undo.clear();
        self.redo.clear();
        self.refresh_fog();
        Ok(self.snapshot())
    }
    pub fn apply(&mut self, index: usize, mode: &str, symbol: &str) -> Result<EditResult, String> {
        if index >= self.cells.len() { return Err("Cell is outside the board.".into()); }
        if self.puzzle.cells[index].given.is_some() && self.visible[index]
            && mode == "value"
        {
            return Err("Visible given digits cannot be overwritten.".into());
        }
        self.apply_many(&[index], mode, symbol)
    }

    /// Apply a single keypad action to all selected editable cells. Undo/redo
    /// treats the group as one edit and fog is recalculated only once.
    pub fn apply_many(&mut self, indices: &[usize], mode: &str, symbol: &str) -> Result<EditResult, String> {
        if !matches!(mode, "value" | "corner" | "center" | "color" | "erase") {
            return Err("Unknown input mode.".into());
        }
        if mode == "color" && !valid_color(symbol) {
            return Err("Invalid palette color.".into());
        }
        if mode != "erase" && mode != "color" && !valid_symbol(symbol) {
            return Err("Enter one digit or uppercase letter.".into());
        }
        if indices.len() > self.cells.len() {
            return Err("Too many selected cells.".into());
        }
        let mut selected = Vec::new();
        for &index in indices {
            if index >= self.cells.len() { return Err("Cell is outside the board.".into()); }
            // Player annotations are allowed on fixed givens, including
            // when a drag selection crosses a clue. Only value mode must
            // skip visible givens; erasing annotations never erases a clue.
            // UI may know about additional procedurally revealed fog.
            let can_edit = mode != "value"
                || self.puzzle.cells[index].given.is_none()
                || !self.visible[index];
            if can_edit && !selected.contains(&index) {
                selected.push(index);
            }
        }
        if selected.is_empty() { return Err("No editable cells selected.".into()); }
        // When some cells already contain the symbol, complete the selection
        // rather than erasing those cells. A second press clears them all.
        let all_active = selected.iter().all(|&index| {
            let cell = &self.cells[index];
            match mode {
                "value" => cell.value.as_deref() == Some(symbol),
                "corner" => cell.corner.iter().any(|s| s == symbol),
                "center" => cell.center.iter().any(|s| s == symbol),
                "color" => cell.color.as_deref() == Some(symbol),
                _ => false,
            }
        });
        let mut changes = Vec::new();
        for &index in &selected {
            let before = self.cells[index].clone();
            let next = &mut self.cells[index];
            match mode {
                "value" => next.value = if all_active { None } else { Some(symbol.to_owned()) },
                "corner" => {
                    if all_active {
                        next.corner.retain(|s| s != symbol);
                    } else if !next.corner.iter().any(|s| s == symbol) {
                        toggle(&mut next.corner, symbol);
                    }
                }
                "center" => {
                    if all_active {
                        next.center.retain(|s| s != symbol);
                    } else if !next.center.iter().any(|s| s == symbol) {
                        toggle(&mut next.center, symbol);
                    }
                }
                "color" => next.color = if all_active { None } else { Some(symbol.to_owned()) },
                "erase" => *next = InputCell::default(),
                _ => unreachable!(),
            }
            let after = next.clone();
            if before != after { changes.push(CellChange { index, before, after }); }
        }
        let index = *selected.last().unwrap();
        let changed_indices: Vec<usize> = changes.iter().map(|c| c.index).collect();
        if !changes.is_empty() {
            self.undo.push(Edit { changes });
            if self.undo.len() > 300 { self.undo.remove(0); }
            self.redo.clear();
        }
        self.refresh_fog();
        Ok(self.result(index, &changed_indices))
    }
    /// Apply quick notes or Hint+ as one reversible edit. Only an explicitly
    /// provided value can fill an empty cell. Preserve colours, authored
    /// clues and fog; validate the whole batch before mutating anything.
    pub fn apply_pencil_updates(&mut self, updates: Vec<PencilUpdate>) -> Result<EditResult, String> {
        if updates.is_empty() || updates.len() > self.cells.len() {
            return Err("Invalid pencil update batch.".into());
        }
        let mut seen_indices = std::collections::HashSet::new();
        for update in &updates {
            if update.index >= self.cells.len() || !seen_indices.insert(update.index) {
                return Err("Invalid or repeated pencil cell index.".into());
            }
            for marks in [&update.corner, &update.center] {
                let mut unique = std::collections::HashSet::new();
                if marks.len() > 26 ||
                    marks.iter().any(|s| !valid_symbol(s) || !unique.insert(s))
                {
                    return Err("Invalid candidate marks.".into());
                }
            }
            if let Some(value) = &update.value {
                // Automated pencil promotions must never overwrite a clue or
                // a value entered by the player, even under adventure fog.
                if !valid_symbol(value) ||
                    self.cells[update.index].value.is_some() ||
                    self.puzzle.cells[update.index].given.is_some() ||
                    !self.visible[update.index]
                {
                    return Err("Cannot promote this cell to a large digit.".into());
                }
            }
        }
        let fallback = updates.last().unwrap().index;
        let mut changes = Vec::new();
        for update in updates {
            let before = self.cells[update.index].clone();
            let current = &mut self.cells[update.index];
            current.corner = update.corner;
            current.center = update.center;
            if let Some(value) = update.value { current.value = Some(value); }
            let after = current.clone();
            if before != after {
                changes.push(CellChange { index: update.index, before, after });
            }
        }
        let indices: Vec<usize> = changes.iter().map(|change| change.index).collect();
        if !changes.is_empty() {
            self.undo.push(Edit { changes });
            if self.undo.len() > 300 { self.undo.remove(0); }
            self.redo.clear();
        }
        self.refresh_fog();
        Ok(self.result(*indices.last().unwrap_or(&fallback), &indices))
    }

    pub fn undo(&mut self) -> Result<EditResult, String> {
        let edit = self.undo.pop().ok_or_else(|| "Nothing to undo.".to_string())?;
        let mut indices = Vec::new();
        for change in &edit.changes {
            self.cells[change.index] = change.before.clone();
            indices.push(change.index);
        }
        let index = *indices.last().expect("a stored edit must change a cell");
        self.redo.push(edit);
        self.refresh_fog();
        Ok(self.result(index, &indices))
    }
    pub fn redo(&mut self) -> Result<EditResult, String> {
        let edit = self.redo.pop().ok_or_else(|| "Nothing to redo.".to_string())?;
        let mut indices = Vec::new();
        for change in &edit.changes {
            self.cells[change.index] = change.after.clone();
            indices.push(change.index);
        }
        let index = *indices.last().expect("a stored edit must change a cell");
        self.undo.push(edit);
        self.refresh_fog();
        Ok(self.result(index, &indices))
    }
}

#[cfg(test)]
const DEMO: &str = r#"{
  "id":"sudokupadx-demo-v1",
  "metadata":{"title":"First Steps · 初始练习","author":"SudokuPad X","rules":"Fill each row, column and 3×3 region with digits 1–9.\n每行、每列、每个 3×3 宫填入 1–9。"},
  "cells":[
    [{"value":5},{"value":3},{},{},{"value":7},{},{},{},{}],
    [{"value":6},{},{},{"value":1},{"value":9},{"value":5},{},{},{}],
    [{},{"value":9},{"value":8},{},{},{},{},{"value":6},{}],
    [{"value":8},{},{},{},{"value":6},{},{},{},{"value":3}],
    [{"value":4},{},{},{"value":8},{},{"value":3},{},{},{"value":1}],
    [{"value":7},{},{},{},{"value":2},{},{},{},{"value":6}],
    [{},{"value":6},{},{},{},{},{"value":2},{"value":8},{}],
    [{},{},{"value":4},{"value":1},{"value":9},{},{},{"value":5}],
    [{},{},{},{},{"value":8},{},{},{"value":7},{"value":9}]
  ],
  "regions":[
    [[0,0],[0,1],[0,2],[1,0],[1,1],[1,2],[2,0],[2,1],[2,2]],
    [[0,3],[0,4],[0,5],[1,3],[1,4],[1,5],[2,3],[2,4],[2,5]],
    [[0,6],[0,7],[0,8],[1,6],[1,7],[1,8],[2,6],[2,7],[2,8]],
    [[3,0],[3,1],[3,2],[4,0],[4,1],[4,2],[5,0],[5,1],[5,2]],
    [[3,3],[3,4],[3,5],[4,3],[4,4],[4,5],[5,3],[5,4],[5,5]],
    [[3,6],[3,7],[3,8],[4,6],[4,7],[4,8],[5,6],[5,7],[5,8]],
    [[6,0],[6,1],[6,2],[7,0],[7,1],[7,2],[8,0],[8,1],[8,2]],
    [[6,3],[6,4],[6,5],[7,3],[7,4],[7,5],[8,3],[8,4],[8,5]],
    [[6,6],[6,7],[6,8],[7,6],[7,7],[7,8],[8,6],[8,7],[8,8]]
  ]
}"#;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn raw_and_scl_roundtrip() {
        let original = load(DEMO).unwrap();
        assert_eq!((original.rows, original.cols), (9, 9));
        assert_eq!(original.cells[0].given.as_deref(), Some("5"));
        let packed = format!("scl{}", lz_str::compress_to_base64(DEMO));
        let unpacked = load(&packed).unwrap();
        assert_eq!(unpacked.cells[0].given.as_deref(), Some("5"));
        assert_eq!(unpacked.regions.len(), 9);
    }
    #[test]
    fn compact_literal_without_eval() {
        let doc = "{id:'compact',metadata:{title:'Test'},cells:[[{value:1},{}],[{},{}]],lines:[]}";
        let board = load(doc).unwrap();
        assert_eq!(board.key, "compact");
        assert_eq!(board.cells[0].given.as_deref(), Some("1"));
    }
    #[test]
    fn compact_sparse_cells_and_atom_tokens() {
        let raw = "{id:'compact-sparse',metadata:{title:'Sparse'},ce:[[,,{v:1}],[{value:2},,]],re:[],l:[{wp:[[0,0],[1,1]],c:'#fff',th:2,r:t}],u:[{ct:[1,1],w:1,h:1,te:'t,f,n'}]}";
        let doc = load(raw).unwrap();
        assert_eq!(doc.rows, 2);
        assert_eq!(doc.cols, 3);
        assert_eq!(doc.lines[0]["wayPoints"], serde_json::json!([[0,0],[1,1]]));
        assert_eq!(doc.underlays[0]["text"], "t,f,n");
    }
    #[test]
    fn compact_empty_final_column_preserves_nine_by_nine_and_fog() {
        let row = "[,,,,,,,,]";
        let cells = std::iter::repeat(row).take(9).collect::<Vec<_>>().join(",");
        let raw = format!("{{ce:[{cells}],metadata:{{t:'World 01',solution:'{}'}},fl:[[5,8]],l:[{{wp:[[5.5,8.5],[6.5,7.5]],c:cccccc,th:20}}],u:[{{ct:[5.5,8.5],w:0.8,h:0.8,c2:cccccc,r:t}}]}}", "1".repeat(81));
        let packed = format!("scl{}", lz_str::compress_to_base64(&raw));
        let board = load(&packed).unwrap();
        assert_eq!((board.rows, board.cols, board.cells.len()), (9, 9, 81));
        assert_eq!(board.foglight, Some(vec![53]));
        assert_eq!(board.solution.as_ref().unwrap().len(), 81);
        assert_eq!(board.title, "World 01");
        assert_eq!(board.lines[0]["color"], "#cccccc");
        assert_eq!(board.underlays[0]["backgroundColor"], "#cccccc");
        assert_eq!(board.underlays[0]["center"], board.lines[0]["wayPoints"][0]);
    }
    #[test]
    fn compact_final_empty_cell_does_not_shift_givens_or_expand_other_arrays() {
        let board = load("{ce:[[{v:1},],[,{v:2}]],re:[[[0,0],[0,1],]],l:[]}").unwrap();
        assert_eq!((board.rows, board.cols), (2, 2));
        assert_eq!(board.cells[0].given.as_deref(), Some("1"));
        assert_eq!(board.cells[3].given.as_deref(), Some("2"));
        assert_eq!(board.regions[0].as_array().unwrap().len(), 2);
        let plain = load("{cells:[[{value:1},],[{},{}]]}").unwrap();
        assert_eq!((plain.rows, plain.cols), (2, 2));
    }
    #[test]
    fn compact_bulb_geometry_and_style_match_expanded_scl() {
        let compact = r##"{ce:[[{}, {}, {}],[{}, {}, {}]],
            l:[{wp:[[0.5,2.5],[1.5,1.5]],c:'#888888',th:12,r:t}],
            u:[{ct:[0.5,2.5],w:0.7,h:0.7,c1:'#555555',c2:'#888888',r:t}],
            o:[{ct:[1.5,1.5],w:0.3,h:0.3,c2:'#ffffff',r:f,
                backgroundColor:'#123456'}]}"##;
        let packed = format!("scl{}", lz_str::compress_to_base64(compact));
        let board = load(&packed).unwrap();
        let line = &board.lines[0];
        let bulb = &board.underlays[0];
        assert_eq!(line["wayPoints"][0], bulb["center"]);
        assert_eq!(bulb["center"], serde_json::json!([0.5, 2.5]));
        assert_eq!(line["rounded"], true);
        assert_eq!(bulb["rounded"], true);
        assert_eq!(bulb["borderColor"], "#555555");
        assert_eq!(bulb["backgroundColor"], line["color"]);
        assert_eq!(board.overlays[0]["backgroundColor"], "#123456");
        assert_eq!(board.overlays[0]["rounded"], false);
    }
    #[test]
    fn compact_color_atoms() {
        let src = "{id:'color',metadata:{title:'Color'},ce:[[{v:1},{}]],l:[{c:#0,wp:[[0,0],[0,1]]}],u:[{stroke:ffffff,fill:ffffff20,ct:[0,0]}]}";
        let board = load(src).unwrap();
        assert_eq!(board.lines[0]["color"], "#000000");
        assert_eq!(board.underlays[0]["stroke"], "#ffffff");
    }
    #[test]
    fn notes_and_undo_redo() {
        let mut session = Session::new(load(DEMO).unwrap());
        assert!(session.apply(0, "value", "9").is_err());
        session.apply(2, "value", "9").unwrap();
        session.apply(2, "corner", "2").unwrap();
        assert_eq!(session.snapshot().cells[2].corner, vec!["2"]);
        session.undo().unwrap();
        assert!(session.snapshot().cells[2].corner.is_empty());
        assert_eq!(session.snapshot().cells[2].value.as_deref(), Some("9"));
        session.redo().unwrap();
        assert_eq!(session.snapshot().cells[2].corner, vec!["2"]);
    }

    #[test]
    fn quick_pencil_batch_is_atomic_and_undoable_without_touching_values() {
        let mut session = Session::new(load(DEMO).unwrap());
        session.apply(2, "value", "4").unwrap();
        session.apply(2, "color", "#f8cd75").unwrap();
        let update = |index, corner: Vec<&str>, center: Vec<&str>| PencilUpdate {
            index,
            corner: corner.into_iter().map(str::to_owned).collect(),
            center: center.into_iter().map(str::to_owned).collect(),
            value: None,
        };
        let edits = vec![
            update(2, vec!["7"], vec!["1", "6"]),
            update(3, vec![], vec!["2", "8"]),
        ];
        let result = session.apply_pencil_updates(edits).unwrap();
        assert_eq!(result.changes.len(), 2);
        assert_eq!(session.snapshot().cells[2].value.as_deref(), Some("4"));
        assert_eq!(session.snapshot().cells[2].color.as_deref(), Some("#f8cd75"));
        assert_eq!(session.snapshot().cells[3].center, vec!["2", "8"]);
        session.undo().unwrap();
        assert!(session.snapshot().cells[3].center.is_empty());
        assert!(session.snapshot().cells[2].center.is_empty());
        assert_eq!(session.snapshot().cells[2].value.as_deref(), Some("4"));
        session.redo().unwrap();
        assert_eq!(session.snapshot().cells[2].corner, vec!["7"]);

        // Reject the full batch, not just the malformed cell at its end.
        let before = session.snapshot().cells;
        assert!(session.apply_pencil_updates(vec![
            update(3, vec![], vec!["9"]),
            update(4, vec![], vec!["not-a-digit"]),
        ]).is_err());
        assert_eq!(session.snapshot().cells, before);
        assert!(session.apply_pencil_updates(vec![
            update(3, vec![], vec!["1"]),
            update(3, vec![], vec!["2"]),
        ]).is_err());
    }

    #[test]
    fn hint_plus_promotes_notes_and_digit_in_one_undo_step() {
        let mut session = Session::new(load(DEMO).unwrap());
        session.apply(2, "center", "3").unwrap();
        session.apply(2, "center", "4").unwrap();
        session.apply(3, "corner", "8").unwrap();
        let before = session.snapshot().cells;
        let update = |index, corner: Vec<&str>, center: Vec<&str>, value: Option<&str>| PencilUpdate {
            index,
            corner: corner.into_iter().map(str::to_owned).collect(),
            center: center.into_iter().map(str::to_owned).collect(),
            value: value.map(str::to_owned),
        };
        let edit = session.apply_pencil_updates(vec![
            update(2, vec![], vec![], Some("4")),
            update(3, vec![], vec![], Some("8")),
        ]).unwrap();
        assert_eq!(edit.changes.len(), 2);
        assert_eq!(session.snapshot().cells[2].value.as_deref(), Some("4"));
        assert!(session.snapshot().cells[2].center.is_empty());
        assert_eq!(session.snapshot().cells[3].value.as_deref(), Some("8"));
        session.undo().unwrap();
        assert_eq!(session.snapshot().cells, before);
        session.redo().unwrap();
        assert_eq!(session.snapshot().cells[2].value.as_deref(), Some("4"));
        assert_eq!(session.snapshot().cells[3].value.as_deref(), Some("8"));

        // Validate the entire batch before writing anything.
        let unchanged = session.snapshot().cells;
        assert!(session.apply_pencil_updates(vec![
            update(5, vec![], vec![], Some("2")),
            update(0, vec![], vec![], Some("9")),
        ]).is_err()); // authored clue at cell 0
        assert_eq!(session.snapshot().cells, unchanged);
        assert!(session.apply_pencil_updates(vec![
            update(2, vec![], vec![], Some("3")),
        ]).is_err()); // an existing player value
        assert_eq!(session.snapshot().cells, unchanged);
    }

    #[test]
    fn fogged_authored_clue_accepts_player_notes_and_survives_restore() {
        let raw = r#"{"metadata":{"solution":"1234"},
            "cells":[[{"value":1},{}],[{},{}]],
            "foglight":[[0,1]]}"#;
        let mut session = Session::new(load(raw).unwrap());
        assert!(!session.snapshot().visible[0]);
        assert_eq!(session.puzzle.cells[0].given.as_deref(), Some("1"));

        session.apply(0, "corner", "2").unwrap();
        session.apply(0, "center", "3").unwrap();
        session.apply(0, "value", "8").unwrap();
        assert_eq!(session.snapshot().cells[0].corner, vec!["2"]);
        assert_eq!(session.snapshot().cells[0].center, vec!["3"]);
        assert_eq!(session.snapshot().cells[0].value.as_deref(), Some("8"));
        assert_eq!(session.puzzle.cells[0].given.as_deref(), Some("1"));

        session.undo().unwrap();
        assert!(session.snapshot().cells[0].value.is_none());
        let saved = session.snapshot().cells;
        let mut restored = Session::new(load(raw).unwrap());
        restored.restore(saved).unwrap();
        assert_eq!(restored.snapshot().cells[0].corner, vec!["2"]);
        assert_eq!(restored.snapshot().cells[0].center, vec!["3"]);
        restored.apply(0, "erase", "").unwrap();
        assert_eq!(restored.snapshot().cells[0], InputCell::default());
    }

    #[test]
    fn visible_givens_accept_notes_but_never_overwrite_the_clue() {
        let raw = r#"{"cells":[[{"value":1},{}],[{},{}]],
            "foglight":[[0,0],[0,1]]}"#;
        let mut session = Session::new(load(raw).unwrap());
        assert!(session.snapshot().visible[0]);
        assert_eq!(session.puzzle.cells[0].given.as_deref(), Some("1"));

        session.apply(0, "corner", "2").unwrap();
        session.apply(0, "center", "3").unwrap();
        assert_eq!(session.snapshot().cells[0].corner, vec!["2"]);
        assert_eq!(session.snapshot().cells[0].center, vec!["3"]);
        assert!(session.apply(0, "value", "8").is_err());
        assert!(session.snapshot().cells[0].value.is_none());

        // Dragged selection includes a clue; every cell receives the mark.
        let result = session.apply_many(&[0, 1, 2], "corner", "5").unwrap();
        assert_eq!(result.changes.len(), 3);
        assert_eq!(session.snapshot().cells[0].corner, vec!["2", "5"]);
        assert_eq!(session.snapshot().cells[1].corner, vec!["5"]);
        assert_eq!(session.snapshot().cells[2].corner, vec!["5"]);
        session.undo().unwrap();
        assert_eq!(session.snapshot().cells[0].corner, vec!["2"]);
        assert!(session.snapshot().cells[1].corner.is_empty());
        session.redo().unwrap();
        assert!(session.snapshot().cells[0].corner.contains(&"5".to_string()));

        // Candidate marks survive saved-state restoration even on givens.
        let saved=session.snapshot().cells;
        let mut restored=Session::new(load(raw).unwrap());
        restored.restore(saved).unwrap();
        assert_eq!(restored.snapshot().cells[0].center, vec!["3"]);
        assert_eq!(restored.snapshot().cells[0].corner, vec!["2", "5"]);
        restored.apply(0, "erase", "").unwrap();
        assert_eq!(restored.snapshot().cells[0], InputCell::default());
        assert_eq!(restored.puzzle.cells[0].given.as_deref(), Some("1"));
    }

    #[test]
    fn visible_given_candidate_notes_survive_nonfog_checkpoint() {
        let raw = r#"{"cells":[[{"value":1},{}],[{},{}]]}"#;
        let mut session = Session::new(load(raw).unwrap());
        session.apply_many(&[0, 1], "center", "4").unwrap();
        assert_eq!(session.snapshot().cells[0].center, vec!["4"]);
        assert_eq!(session.snapshot().cells[1].center, vec!["4"]);
        let saved=session.snapshot().cells;
        let mut restored=Session::new(load(raw).unwrap());
        restored.restore(saved).unwrap();
        assert_eq!(restored.snapshot().cells[0].center, vec!["4"]);
        assert!(restored.apply(0, "value", "9").is_err());
        assert!(restored.snapshot().cells[0].value.is_none());
        let mut invalid=restored.snapshot().cells;
        invalid[0].value=Some("9".to_owned());
        assert!(restored.restore(invalid).is_err());
    }

    #[test]
    fn manual_progress_check_reports_counts_without_mutating_fog_or_history() {
        let raw = r#"{"metadata":{"solution":"1234"},"cells":[[{"value":1},{}],[{},{}]],
          "foglight":[[0,1]]}"#;
        let mut session = Session::new(load(raw).unwrap());
        session.apply(1, "value", "9").unwrap();
        session.apply(2, "corner", "9").unwrap();
        let before = session.snapshot();
        let check = session.check_progress();
        assert!(check.has_solution);
        assert_eq!(check.checked, 1);
        assert_eq!(check.unverifiable, 0);
        assert_eq!(check.mistakes, 1);
        assert_eq!(session.snapshot().visible, before.visible);
        assert_eq!(session.snapshot().can_undo, before.can_undo);
        assert_eq!(session.snapshot().cells[1].value, before.cells[1].value);
        session.apply(1, "value", "2").unwrap();
        assert_eq!(session.check_progress().mistakes, 0);
    }

    #[test]
    fn manual_progress_check_never_claims_correctness_without_a_solution() {
        let mut session = Session::new(load(DEMO).unwrap());
        session.apply(2, "value", "9").unwrap();
        let check = session.check_progress();
        assert!(!check.has_solution);
        assert_eq!(check.checked, 0);
        assert_eq!(check.unverifiable, 1);
        assert_eq!(check.mistakes, 0);
    }

    #[test]
    fn world_01_source_trigger_regression() {
        // Trigger graph and initial light from the user-provided 6qa9kj93b2
        // SCL. No embedded browser scripts or unrevealed solution digits.
        // Group by source for a readable fixture, preserving all 170 rules.
        let groups = "
r1c1:r1c1
r1c2:r1c2,r1c2,r1c1,r1c3
r1c3:r1c3
r1c4:r1c4
r1c8:r1c8
r1c9:r1c9
r2c1:r2c1,r2c1,r3c1
r2c2:r2c2
r2c3:r2c3
r2c4:r2c4
r2c5:r2c5
r2c8:r2c8
r2c9:r2c9,r2c9,r5c9,r5c8,r4c8,r3c8,r2c8,r1c8,r1c9,r3c9,r4c9,r8c9,r9c9,r9c8,r2c9,r2c8,r1c8,r1c9
r3c1:r3c1
r3c2:r3c2
r3c3:r3c3
r3c4:r3c4
r3c5:r3c5
r3c8:r3c8
r3c9:r3c9
r4c1:r4c1,r1c1,r1c2,r1c3,r1c4,r1c8,r1c9,r2c1,r2c2,r2c3,r2c4,r2c5,r2c8,r2c9,r3c1,r3c2,r3c3,r3c4,r3c5,r3c8,r3c9,r4c1,r4c2,r4c3,r4c4,r4c5,r4c8,r4c9,r5c1,r5c2,r5c3,r5c4,r5c5,r5c8,r5c9,r6c1,r6c2,r6c3,r6c4,r6c5,r6c6,r6c7,r7c1,r7c2,r7c3,r7c4,r8c1,r8c2,r8c3,r8c4,r8c9,r9c1,r9c2,r9c3,r9c4,r9c5,r9c6,r9c7,r9c8,r9c9
r4c2:r4c2
r4c3:r4c3
r4c4:r4c4
r4c5:r4c5
r4c8:r4c8
r4c9:r4c9
r5c1:r5c1
r5c2:r5c2
r5c3:r5c3
r5c4:r5c4
r5c5:r5c5
r5c8:r5c8
r5c9:r5c9
r6c1:r6c1
r6c2:r6c2
r6c3:r6c3
r6c4:r6c4
r6c5:r6c5
r6c6:r6c6
r6c7:r6c7
r7c1:r7c1,r7c1,r7c2,r8c2,r8c3,r8c1,r9c1,r9c2
r7c2:r7c2
r7c3:r7c3
r7c4:r7c4
r8c1:r8c1
r8c2:r8c2
r8c3:r8c3
r8c4:r8c4
r8c9:r8c9
r9c1:r9c1
r9c2:r9c2
r9c3:r9c3
r9c4:r9c4
r9c5:r9c5
r9c6:r9c6
r9c7:r9c7
r9c8:r9c8
r9c9:r9c9
r4c6:r4c6,r1c4,r2c4,r3c4,r4c4,r5c4,r6c4,r7c4,r8c4,r9c4,r9c3,r2c3
r3c7:r3c7,r6c6,r9c6,r2c2,r6c7,r7c7
r2c7:r2c7,r2c5,r9c5,r3c5,r4c5";
        let mut triggers=Vec::new();
        for group in groups.trim().lines() {
            let (source,targets)=group.split_once(':').unwrap();
            for target in targets.split(',') {
                triggers.push(format!("{{trigger:{{type:'cellvalue',cell:'{source}'}},effect:{{type:'foglight',ce:'{target}'}}}}"));
            }
        }
        assert_eq!(triggers.len(),170);
        let initial="[[0,4],[0,5],[1,5],[2,5],[3,5],[2,6],[1,6],[0,6],[3,6],[4,6],[4,5],[5,7],[5,8],[6,8],[6,7],[6,6],[6,5],[6,4],[7,4],[7,5],[7,6],[7,7]]";
        let shown=[(4,'9'),(5,'8'),(6,'7'),(32,'1'),(41,'2'),(33,'3')];
        let mut solution=vec!['.';81];
        for (index,digit) in shown { solution[index]=digit; }
        let solution:String=solution.into_iter().collect();
        let cells=std::iter::repeat("[,,,,,,,,]").take(9).collect::<Vec<_>>().join(",");
        let raw=format!("{{metadata:{{t:'World 01',solution:'{solution}',grids:[{{top:0,left:0,w:9,h:9,t:'Rules'}}]}},foglight:{initial},triggereffect:[{}],ce:[{cells}],l:[{{wp:[[3.5,5.5],[4.5,5.5],[3.5,6.5],[0.5,6.5],[0.5,4.5]],c:'#cccf',th:19.2}}],u:[{{ct:[3.5,5.5],w:0.8,h:0.8,r:t,c2:'#cccf'}}]}}",triggers.join(","));
        let packed=format!("scl{}",lz_str::compress_to_base64(&raw));
        let mut session=Session::new(load(&packed).unwrap());
        assert_eq!((session.puzzle.rows,session.puzzle.cols),(9,9));
        assert_eq!(session.puzzle.triggers.len(),170);
        assert_eq!(session.puzzle.sectors[0].cells.len(),81);
        assert_eq!(session.puzzle.lines[0]["wayPoints"][0],session.puzzle.underlays[0]["center"]);
        assert_eq!(session.puzzle.underlays[0]["rounded"],true);
        assert_eq!(session.puzzle.underlays[0]["backgroundColor"],"#cccf");
        let initial=session.snapshot().visible;
        assert_eq!(initial.iter().filter(|&&v|v).count(),22);
        for (index,digit) in [(4,"9"),(5,"8"),(6,"7"),(41,"2"),(33,"3")] {
            session.apply(index,"value",digit).unwrap();
        }
        assert_eq!(session.snapshot().visible,initial);
        session.apply(32,"center","1").unwrap();
        session.apply(32,"value","9").unwrap();
        assert_eq!(session.snapshot().visible,initial);
        session.apply(32,"value","1").unwrap();
        let revealed=session.snapshot().visible;
        assert_eq!(revealed.iter().filter(|&&v|v).count(),33);
        for row in 0..9 { assert!(revealed[row*9+3]); }
        assert!(revealed[74]); // R9C3
        assert!(revealed[11]); // R2C3
        assert!(!revealed[31]); // R4C5: adjacent but not an authored target
        session.undo().unwrap();
        assert_eq!(session.snapshot().visible,initial);
        session.redo().unwrap();
        assert_eq!(session.snapshot().visible,revealed);
        let mut restored=Session::new(load(&packed).unwrap());
        restored.restore(session.snapshot().cells).unwrap();
        assert_eq!(restored.snapshot().visible,revealed);
    }

    #[test]
    fn compact_nine_column_fog_uses_only_authored_trigger_targets() {
        let row="[,,,,,,,,]";
        let cells=std::iter::repeat(row).take(9).collect::<Vec<_>>().join(",");
        let raw=format!("{{ce:[{cells}],md:{{solution:'{}'}},fl:[[3,6]],te:[{{trigger:{{type:'cellvalue',cell:'r4c7'}},effect:{{type:'foglight',cells:'r4c9r9c9'}}}}]}}", "123456789".repeat(9));
        let packed=format!("scl{}",lz_str::compress_to_base64(&raw));
        let mut session=Session::new(load(&packed).unwrap());
        assert_eq!(session.puzzle.cols,9);
        assert!(session.check_progress().has_solution);
        session.apply(33,"center","7").unwrap();
        assert!(!session.snapshot().visible[35]);
        session.apply(33,"value","8").unwrap();
        assert!(!session.snapshot().visible[35]);
        session.apply(33,"value","7").unwrap();
        let visible=session.snapshot().visible;
        assert!(visible[35]);
        assert!(visible[80]);
        assert_eq!(visible.iter().filter(|&&v|v).count(),3);
        session.undo().unwrap();
        assert!(!session.snapshot().visible[35]);
        session.redo().unwrap();
        assert_eq!(session.snapshot().visible,visible);
        let mut restored=Session::new(load(&packed).unwrap());
        restored.restore(session.snapshot().cells).unwrap();
        assert_eq!(restored.snapshot().visible,visible);
    }

    #[test]
    fn missing_or_unsupported_script_does_not_reveal_default_neighbors() {
        for raw in [
            r#"{"metadata":{"solution":"1234"},"cells":[[{},{}],[{},{}]],"fl":[[0,0]]}"#,
            r#"{"metadata":{"solution":"1234"},"cells":[[{},{}],[{},{}]],
                "fl":[[0,0]],"te":[{"trigger":{"type":"unknown"},"effect":{"type":"foglight","cells":"r2c2"}}]}"#,
            r#"{"cells":[[{},{}],[{},{}]],"fl":[[0,0]]}"#,
            r#"{"metadata":{"solution":"1234","bossGates":[]},"cells":[[{},{}],[{},{}]],"fl":[[0,0]]}"#,
        ] {
            let mut session=Session::new(load(raw).unwrap());
            session.apply(0,"value","1").unwrap();
            assert_eq!(session.snapshot().visible,vec![true,false,false,false]);
        }
    }

    #[test]
    fn dynamic_fog_reveals_only_when_all_trigger_cells_correct() {
        let raw = r#"{"metadata":{"solution":"1234"},"cells":[[{},{}],[{},{}]],
          "foglight":[[0,0],[0,1]],
          "triggereffect":[{"trigger":{"type":"cellvalue","cell":"r1c1r1c2"},
           "effect":{"type":"foglight","cells":"r2c2"}}]}"#;
        let mut session=Session::new(load(raw).unwrap());
        assert_eq!(session.snapshot().visible,vec![true,true,false,false]);
        session.apply(0,"value","1").unwrap();
        assert!(!session.snapshot().visible[3]);
        session.apply(1,"value","3").unwrap();
        assert!(!session.snapshot().visible[3]);
        session.apply(1,"value","2").unwrap();
        assert!(session.snapshot().visible[3]);
        session.undo().unwrap();
        assert!(!session.snapshot().visible[3]);
        session.redo().unwrap();
        assert!(session.snapshot().visible[3]);
    }
    #[test]
    fn given_only_fog_triggers_do_not_activate_and_covered_cells_are_editable() {
        let raw = r#"{"metadata":{"solution":"1234"},"cells":[[{"value":1},{}],[{},{}]],
          "foglight":[[0,1]],
          "triggereffect":[
            {"trigger":{"type":"cellvalue","cell":"r1c1"},
             "effect":{"type":"foglight","cells":"r2c2"}},
            {"trigger":{"type":"cellvalue","cell":"r1c1r2c1"},
             "effect":{"type":"foglight","cells":"r2c1"}}]}"#;
        let mut session = Session::new(load(raw).unwrap());
        assert_eq!(session.snapshot().visible, vec![false,true,false,false]);
        // A player can enter the correct value into an as-yet fogged cell.
        session.apply(2, "value", "3").unwrap();
        assert_eq!(session.snapshot().visible, vec![false,true,true,false]);
        session.undo().unwrap();
        assert_eq!(session.snapshot().visible, vec![false,true,false,false]);
        session.redo().unwrap();
        assert_eq!(session.snapshot().visible, vec![false,true,true,false]);
    }

    #[test]
    fn bulk_input_is_one_undoable_edit_and_does_not_erase_matching_values() {
        let raw = r#"{"metadata":{"solution":"1234"},"cells":[[{"value":1},{}],[{},{}]],
          "foglight":[[0,1]],"triggereffect":[
          {"trigger":{"type":"cellvalue","cell":"r1c2r2c1"},
           "effect":{"type":"foglight","cells":"r2c2"}}]}"#;
        let mut session = Session::new(load(raw).unwrap());
        session.apply(1, "value", "2").unwrap();
        let result = session.apply_many(&[0,1,2,2], "value", "2").unwrap();
        assert_eq!(result.changes.len(), 2); // Hidden given is editable; matching value skipped.
        assert_eq!(session.snapshot().cells[0].value.as_deref(), Some("2"));
        assert_eq!(session.snapshot().cells[1].value.as_deref(), Some("2"));
        assert_eq!(session.snapshot().cells[2].value.as_deref(), Some("2"));
        session.undo().unwrap();
        assert!(session.snapshot().cells[0].value.is_none());
        assert!(session.snapshot().cells[2].value.is_none());
        assert_eq!(session.snapshot().cells[1].value.as_deref(), Some("2"));
        // Set two cells in a single transaction, then undo both at once.
        session.apply_many(&[1,2], "value", "3").unwrap();
        assert_eq!(session.snapshot().cells[1].value.as_deref(), Some("3"));
        assert_eq!(session.snapshot().cells[2].value.as_deref(), Some("3"));
        let undone = session.undo().unwrap();
        assert_eq!(undone.changes.len(), 2);
        assert_eq!(session.snapshot().cells[1].value.as_deref(), Some("2"));
        assert!(session.snapshot().cells[2].value.is_none());
        session.redo().unwrap();
        assert_eq!(session.snapshot().cells[2].value.as_deref(), Some("3"));
        session.apply_many(&[1,2], "corner", "5").unwrap();
        assert_eq!(session.snapshot().cells[1].corner, vec!["5"]);
        assert_eq!(session.snapshot().cells[2].corner, vec!["5"]);
        session.apply_many(&[1,2], "corner", "5").unwrap();
        assert!(session.snapshot().cells[1].corner.is_empty());
        assert!(session.snapshot().cells[2].corner.is_empty());
    }

    #[test]
    fn five_linked_adventure_challenges_load_exact_structured_rules() {
        for (scl,expected) in [
            (include_str!("../../../public/puzzles/super-linked-1hh6q5xl6l.scl"),2usize),
            (include_str!("../../../public/puzzles/super-linked-qfnpbofkiq.scl"),2),
            (include_str!("../../../public/puzzles/super-linked-70qpd43i45.scl"),18),
            (include_str!("../../../public/puzzles/super-linked-f4c9vuptqj.scl"),34),
            (include_str!("../../../public/puzzles/super-linked-gnp7aga2sx.scl"),11),
            (include_str!("../../../public/puzzles/super-linked-swxudk82v1.scl"),14),
            (include_str!("../../../public/puzzles/super-linked-kt6bb0wm0k.scl"),10),
            (include_str!("../../../public/puzzles/super-linked-lzer9x4edb.scl"),9),
            (include_str!("../../../public/puzzles/super-linked-jo12qmyc5v.scl"),12),
            (include_str!("../../../public/puzzles/super-linked-80kqa7jo0h.scl"),18),
        ] {
            let puzzle=load(scl).unwrap();
            assert_eq!(puzzle.hint_constraints.len(),expected,
                "linked original's fingerprint-pinned rules must all load");
            assert!(puzzle.hint_constraints.iter().any(|rule|
                rule.get("type").and_then(Value::as_str)==Some("classic_sudoku")));
        }
    }

    #[test]
    fn dismantling_factory_boss_combines_verified_lines_with_authored_antiknight() {
        let src=include_str!("../../../public/puzzles/boss-ny34cxleh8.scl");
        let puzzle=load(src).unwrap();
        let count=|kind:&str|puzzle.hint_constraints.iter()
            .filter(|rule|rule.get("type").and_then(Value::as_str)==Some(kind)).count();
        assert_eq!(count("classic_sudoku"),1);
        assert_eq!(count("thermo"),6);
        assert_eq!(count("whisper"),4);
        assert_eq!(count("anti_knight"),1);
        assert_eq!(puzzle.hint_constraints.len(),12);
    }

    #[test]
    fn thermometer_monster_boss_loads_nine_bulb_directed_paths() {
        let src=include_str!("../../../public/puzzles/boss-frudzw3n73.scl");
        let puzzle=load(src).unwrap();
        let thermos=puzzle.hint_constraints.iter().filter(|rule|
            rule.get("type").and_then(Value::as_str)==Some("thermo")).count();
        assert_eq!(thermos,9);
        assert_eq!(puzzle.hint_constraints.len(),10);
    }

    #[test]
    fn negative_constraint_boss_loads_both_authenticated_global_rules() {
        let src=include_str!("../../../public/puzzles/boss-6cn54q09sv.scl");
        let puzzle=load(src).unwrap();
        let count=|kind:&str|puzzle.hint_constraints.iter()
            .filter(|rule|rule.get("type").and_then(Value::as_str)==Some(kind)).count();
        assert_eq!(count("classic_sudoku"),1);
        assert_eq!(count("anti_kropki_black"),1);
        assert_eq!(count("anti_whisper_anchors"),1);
        assert_eq!(puzzle.hint_constraints.len(),3);
    }

    #[test]
    fn caldera_chaos_boss_receives_all_its_original_typed_rules() {
        let original=include_str!("../../../public/puzzles/super-linked-hfyjv8jqr5.scl");
        assert_eq!(stable_key(original.trim()),"fnv1a-bc4c15c770da3e75",
            "Boss package fingerprint must match the curated sidecar");
        let puzzle=load(original).unwrap();
        assert_eq!((puzzle.rows,puzzle.cols),(9,9));
        let count=|name:&str|puzzle.hint_constraints.iter()
            .filter(|rule|rule.get("type").and_then(Value::as_str)==Some(name)).count();
        assert_eq!(puzzle.hint_constraints.len(),10);
        assert_eq!(count("classic_sudoku"),1);
        assert_eq!(count("thermo"),2);
        assert_eq!(count("arrow"),6);
        assert_eq!(count("anti_knight_anchors"),1);
        assert!(puzzle.hint_rules.is_none(),
            "Legacy boss must use validated typed constraints, not fake generator rules");
    }

    #[test]
    fn snake_and_shared_ten_manifests_are_pinned_to_originals() {
        for (scl,kind,count) in [
            (include_str!("../../../public/puzzles/boss-ofvhfxebg3.scl"),"snake",1),
            (include_str!("../../../public/puzzles/super-linked-u6cj0y3fzy.scl"),"snake",1),
            (include_str!("../../../public/puzzles/boss-vmp8mhugbr.scl"),"shared_ten",11),
        ] {
            let puzzle=load(scl).unwrap();
            assert_eq!(puzzle.hint_constraints.iter().filter(|r|r["type"]==kind).count(),count);
        }
    }

    #[test]
    fn mini_region_lessons_have_pinned_rules() {
        for (input, side, count) in [
            (include_str!("../../../public/puzzles/super-linked-hf8r43jwsj.scl"), 9, 4),
            (include_str!("../../../public/puzzles/super-linked-7asln8p2u1.scl"), 6, 3),
        ] {
            let puzzle = load(input).unwrap();
            assert_eq!((puzzle.rows, puzzle.cols), (side, side));
            assert_eq!(puzzle.hint_constraints.len(), count);
            assert_eq!(puzzle.hint_constraints[0]["type"], "mini_regions");
        }
    }

    #[test]
    fn castle_and_linked_clues_are_bound_to_the_original_9x9_packages() {
        for (input, count) in [
            (include_str!("../../../public/puzzles/boss-boss-the-witching-hour.scl"), 23),
            (include_str!("../../../public/puzzles/boss-boss-hot-cuisine.scl"), 16),
            (include_str!("../../../public/puzzles/boss-boss-saving-grace.scl"), 22),
            (include_str!("../../../public/puzzles/boss-boss-a-nights-tale.scl"), 8),
            (include_str!("../../../public/puzzles/boss-boss-bone-constrictor.scl"), 13),
            (include_str!("../../../public/puzzles/boss-84lyno986x.scl"), 2),
            (include_str!("../../../public/puzzles/boss-mtrhhm8g95.scl"), 18),
            (include_str!("../../../public/puzzles/super-linked-bpij5pdi3x.scl"), 11),
            (include_str!("../../../public/puzzles/super-linked-gidcd5jrz7.scl"), 11),
            (include_str!("../../../public/puzzles/super-linked-dxr2zdfldv.scl"), 13),
            (include_str!("../../../public/puzzles/super-linked-64c4lkb5ss.scl"), 9),
            (include_str!("../../../public/puzzles/super-linked-y4o6cjk9ao.scl"), 2),
            (include_str!("../../../public/puzzles/boss-boss-clones-quad.scl"), 28),
            (include_str!("../../../public/puzzles/boss-boss-big-little-lines.scl"), 22),
            (include_str!("../../../public/puzzles/boss-boss-in10sity.scl"), 16),
            (include_str!("../../../public/puzzles/boss-boss-fantasy-footwork.scl"), 10),
        ] {
            let puzzle = load(input).unwrap();
            assert_eq!((puzzle.rows, puzzle.cols), (9, 9), "{}", puzzle.key);
            assert_eq!(puzzle.hint_constraints.len(), count, "{}", puzzle.key);
        }
    }

    #[test]
    fn saving_the_world_loads_shifted_boxes_and_star_set() {
        let puzzle = load(include_str!("../../../public/puzzles/super-linked-vaz2rx345r.scl")).unwrap();
        assert_eq!((puzzle.rows, puzzle.cols), (11, 11));
        assert_eq!(puzzle.hint_constraints.len(), 11);
        assert_eq!(
            puzzle.hint_constraints.iter().filter(|r| r["type"] == "unique_set").count(),
            10
        );
        assert_eq!(
            puzzle.hint_constraints.iter().filter(|r| r["type"] == "equal_sum_path").count(),
            1
        );
    }

    #[test]
    fn partial_subgrid_puzzles_load_inner_and_left_classic_houses() {
        let mother = load(include_str!("../../../public/puzzles/super-linked-n4c0dem40c.scl")).unwrap();
        assert_eq!((mother.rows, mother.cols), (11, 11));
        assert_eq!(mother.hint_constraints.len(), 27);
        assert_eq!(
            mother.hint_constraints.iter().filter(|r| r["type"] == "unique_set").count(),
            27
        );

        let duel = load(include_str!("../../../public/puzzles/super-linked-dz1iu0r3tl.scl")).unwrap();
        assert_eq!((duel.rows, duel.cols), (11, 22));
        assert_eq!(duel.hint_constraints.len(), 27);
        assert_eq!(
            duel.hint_constraints.iter().filter(|r| r["type"] == "unique_set").count(),
            27
        );
    }

    #[test]
    fn room_and_skyline_bosses_load_their_exact_clues() {
        for (input,kind,count) in [
            (include_str!("../../../public/puzzles/boss-qs2zx7uynr.scl"),"numbered_room",11),
            (include_str!("../../../public/puzzles/boss-xu2ai5oymi.scl"),"skyscraper",8),
        ] {
            let puzzle=load(input).unwrap();
            assert_eq!(puzzle.hint_constraints.len(),21);
            assert_eq!(puzzle.hint_constraints.iter()
                .filter(|r|r["type"]==kind).count(),count);
        }
    }

    #[test]
    fn despair_hall_checks_missing_digits_and_preserves_overlap_answers() {
        let puzzle = load(include_str!("../../../public/puzzles/digits-of-despair.scl")).unwrap();
        let mut game = Session::new(puzzle);
        for (i, expected) in [(813, 9), (862, 1)] {
            for d in 1..=9 {
                game.apply(i, "value", &d.to_string()).unwrap();
                let check = game.check_progress();
                assert_eq!(check.checked, 1);
                assert_eq!(check.unverifiable, 0);
                assert_eq!(check.mistakes, usize::from(d != expected));
                game.undo().unwrap();
            }
        }
        let mut empty = vec![None; 2000];
        complete_despair_hall(&mut empty);
        assert!(empty.iter().all(Option::is_none));
    }

    #[test]
    fn lineage_preserves_zero_and_letter_answers() {
        let puzzle = load(include_str!("../../../public/puzzles/lineage-of-logic.scl")).unwrap();
        let answers = puzzle.solution.as_ref().unwrap();
        assert_eq!(answers.iter().filter(|s| s.as_deref() == Some("0")).count(), 19);
        assert_eq!(answers[1017].as_deref(), Some("0"));
        assert_eq!(answers[33].as_deref(), Some("S"));
    }

    #[test]
    fn despair_zero_is_a_digit_and_reveals_the_hidden_grid() {
        let puzzle = load(include_str!("../../../public/puzzles/digits-of-despair.scl")).unwrap();
        assert_eq!(puzzle.cells[838].given.as_deref(), Some("0"));
        let mut game = Session::new(puzzle);
        assert!(!game.snapshot().visible[1706]);
        game.apply(1658, "value", "0").unwrap();
        assert!(game.snapshot().visible[1706]);
        game.undo().unwrap();
        assert!(!game.snapshot().visible[1706]);
        let plain = load(r#"{"cells":[[{"value":0},{}]],"metadata":{"solution":"01"}}"#).unwrap();
        assert!(plain.cells[0].given.is_none());
        assert!(plain.solution.unwrap()[0].is_none());
    }

    #[test]
    fn four_bundled_original_scls_receive_only_fingerprint_pinned_constraints() {
        let originals = [
            (include_str!("../../../public/puzzles/digits-of-despair.scl"),199usize),
            (include_str!("../../../public/puzzles/lineage-of-logic.scl"),10usize),
            (include_str!("../../../public/puzzles/super-sudokoid-1.scl"),125usize),
            (include_str!("../../../public/puzzles/super-sudokoid-2.scl"),172usize),
        ];
        for (scl,expected) in originals {
            let puzzle=load(scl).unwrap();
            assert_eq!(puzzle.hint_constraints.len(),expected,
                "legacy SCL should inherit precisely its reviewed typed manifest");
            assert!(puzzle.hint_constraints.iter().all(|rule|
                rule.get("type").and_then(Value::as_str).is_some() &&
                rule.get("cells").and_then(Value::as_array).is_some() &&
                (if rule["type"] == "map_grid" {
                    rule["groups"].as_array().is_some_and(|g| matches!(g.len(), 4 | 6 | 9))
                } else {
                    rule.get("unlockCells").and_then(Value::as_array).is_some()
                })));
        }
    }

    #[test]
    fn forged_or_modified_imports_never_inherit_bundled_legacy_rules() {
        let fake = r#"{
            "id":"sxsm_TheM_8832e975540124087658ec99d5b6ca17",
            "metadata":{"title":"Modified copy"},
            "cells":[[{},{}],[{},{}]]
        }"#;
        assert!(load(fake).unwrap().hint_constraints.is_empty());
    }

    #[test]
    fn explicit_adventure_hint_constraints_survive_parse_and_serialization() {
        let raw = r##"{
          "metadata":{"title":"Typed",
            "hintConstraints":[
              {"type":"whisper","cells":[[0,0],[0,1]]},
              {"type":"kropki","cells":[[1,0],[1,1]],"dot":"white",
               "unlockCells":[[0,1]]}
            ]},
          "cells":[[{},{}],[{},{}]],
          "lines":[{"wayPoints":[[0.5,0.5],[0.5,1.5]],"color":"#00aa00"}]
        }"##;
        let puzzle=load(raw).unwrap();
        assert_eq!(puzzle.hint_constraints.len(),2);
        assert_eq!(puzzle.hint_constraints[0]["type"],"whisper");
        assert_eq!(puzzle.hint_constraints[1]["dot"],"white");
        let exported=serde_json::to_value(&puzzle).unwrap();
        assert_eq!(exported["hintConstraints"][0]["type"],"whisper");
        // The line remains a visual primitive and carries no inferred type.
        assert!(exported["lines"][0].get("type").is_none());
    }

    #[test]
    fn reject_bad_payload_and_save() {
        assert!(load("sclnot@valid").is_err());
        assert!(load("{cells:[]}").is_err());
        let mut session = Session::new(load(DEMO).unwrap());
        let mut save = session.snapshot().cells;
        save[0].value = Some("9".into());
        assert!(session.restore(save).is_err());
    }
}
