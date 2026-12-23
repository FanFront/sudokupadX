//! Adventure metadata and fog-of-war parsing. This module is data-only.
use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Sector {
    pub title: String,
    pub author: String,
    pub rules: String,
    pub left: usize,
    pub top: usize,
    pub width: usize,
    pub height: usize,
    pub cells: Vec<usize>,
}

#[derive(Clone, Debug)]
pub struct FogTrigger {
    pub all_correct: Vec<usize>,
    pub reveals: Vec<usize>,
}

/// SudokuPad uses one-based rNcN coordinates. A run of coordinates means
/// a set, not a single numeric identifier.
#[allow(dead_code)]
pub fn cell_refs(text: &str, rows: usize, cols: usize) -> Vec<usize> {
    let mut result = Vec::new();
    let bytes = text.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] != b'r' { i += 1; continue; }
        let mut p = i + 1;
        let start = p;
        while p < bytes.len() && bytes[p].is_ascii_digit() { p += 1; }
        if p == start || p >= bytes.len() || bytes[p] != b'c' { i += 1; continue; }
        let r = text[start..p].parse::<usize>().unwrap_or(0);
        p += 1;
        let col_start = p;
        while p < bytes.len() && bytes[p].is_ascii_digit() { p += 1; }
        if p == col_start { i += 1; continue; }
        let c = text[col_start..p].parse::<usize>().unwrap_or(0);
        if (1..=rows).contains(&r) && (1..=cols).contains(&c) {
            let index = (r - 1) * cols + c - 1;
            if !result.contains(&index) { result.push(index); }
        }
        i = p;
    }
    result
}

fn rectangle_cells(left: usize, top: usize, width: usize, height: usize, rows: usize, cols: usize) -> Vec<usize> {
    let mut cells = Vec::new();
    for row in top..top.saturating_add(height).min(rows) {
        for col in left..left.saturating_add(width).min(cols) {
            cells.push(row * cols + col);
        }
    }
    cells
}

pub fn read_sectors(meta: &Value, rows: usize, cols: usize) -> Vec<Sector> {
    meta.get("grids").and_then(Value::as_array).into_iter().flatten()
        .take(500)
        .filter_map(|grid| {
            let left = grid.get("left")?.as_u64()? as usize;
            let top = grid.get("top")?.as_u64()? as usize;
            let width = grid.get("width").or_else(|| grid.get("w"))?.as_u64()? as usize;
            let height = grid.get("height").or_else(|| grid.get("h"))?.as_u64()? as usize;
            if width == 0 || height == 0 || left >= cols || top >= rows { return None; }
            let cells = rectangle_cells(left, top, width, height, rows, cols);
            Some(Sector {
                title: grid.get("title").or_else(|| grid.get("t")).and_then(Value::as_str).unwrap_or("Sector").to_owned(),
                author: grid.get("author").and_then(Value::as_str).unwrap_or("").to_owned(),
                rules: grid.get("rules").and_then(Value::as_str).unwrap_or("").to_owned(),
                left, top, width, height, cells,
            })
        }).collect()
}

pub fn read_foglight(root: &Value, rows: usize, cols: usize) -> Option<Vec<usize>> {
    let fog = root.get("foglight").or_else(|| root.get("fl"))?.as_array()?;
    let mut result = Vec::new();
    for pair in fog {
        let Some(pair) = pair.as_array() else { continue };
        let (Some(r), Some(c)) = (pair.first().and_then(Value::as_u64), pair.get(1).and_then(Value::as_u64)) else { continue };
        // Foglight source arrays are zero-based [row,column] coordinates.
        if (r as usize) < rows && (c as usize) < cols {
            let index = r as usize * cols + c as usize;
            if !result.contains(&index) { result.push(index); }
        }
    }
    Some(result)
}

// Strict references for executable rules: never drop an invalid member of
// a multi-cell condition, as that would activate the effect too early.
fn trigger_refs(value: &Value, rows: usize, cols: usize) -> Option<Vec<usize>> {
    fn parse(text: &str, rows: usize, cols: usize, result: &mut Vec<usize>) -> Option<()> {
        let mut rest = text.trim();
        while !rest.is_empty() {
            rest = rest.trim_start_matches(|c: char| c.is_ascii_whitespace() || c == ',' || c == ';');
            if rest.is_empty() { break; }
            rest = rest.strip_prefix('r').or_else(|| rest.strip_prefix('R'))?;
            let n = rest.bytes().take_while(|b| b.is_ascii_digit()).count();
            let row = rest[..n].parse::<usize>().ok()?;
            rest = &rest[n..];
            rest = rest.strip_prefix('c').or_else(|| rest.strip_prefix('C'))?;
            let n = rest.bytes().take_while(|b| b.is_ascii_digit()).count();
            let col = rest[..n].parse::<usize>().ok()?;
            rest = &rest[n..];
            if !(1..=rows).contains(&row) || !(1..=cols).contains(&col) { return None; }
            let index = (row - 1) * cols + col - 1;
            if !result.contains(&index) { result.push(index); }
        }
        Some(())
    }
    let mut result = Vec::new();
    if let Some(text) = value.as_str() {
        parse(text, rows, cols, &mut result)?;
    } else {
        for entry in value.as_array()? {
            parse(entry.as_str()?, rows, cols, &mut result)?;
        }
    }
    if result.is_empty() { None } else { Some(result) }
}

pub fn read_triggers(root: &Value, rows: usize, cols: usize) -> Vec<FogTrigger> {
    root.get("triggereffect").or_else(|| root.get("te"))
        .and_then(Value::as_array).into_iter().flatten()
        .take(20000)
        .filter_map(|item| {
            let trigger = item.get("trigger")?;
            let effect = item.get("effect")?;
            if trigger.get("type")?.as_str()? != "cellvalue" ||
               effect.get("type")?.as_str()? != "foglight" { return None; }
            let all_correct = trigger_refs(trigger.get("cell")
                .or_else(|| trigger.get("cells")).or_else(|| trigger.get("ce"))?, rows, cols)?;
            // PuzzleZipper recursively maps cells -> ce, including effects.
            let reveals = trigger_refs(effect.get("cells")
                .or_else(|| effect.get("ce"))?, rows, cols)?;
            Some(FogTrigger { all_correct, reveals })
        }).collect()
}

pub fn read_solution(meta: &Value, rows: usize, cols: usize) -> Option<Vec<Option<String>>> {
    let solution = meta.get("solution").or_else(|| meta.get("s"))?;
    let parse_symbol = |c: char| {
        if c.is_ascii_alphanumeric() && c != '0' { Some(c.to_ascii_uppercase().to_string()) }
        else { None }
    };
    let symbols = if let Some(text) = solution.as_str() {
        text.chars().map(parse_symbol).collect::<Vec<_>>()
    } else if let Some(items) = solution.as_array() {
        let mut symbols = Vec::with_capacity(items.len());
        for item in items {
            let symbol = match item {
                Value::Null => None,
                Value::Number(n) => {
                    let n = n.as_u64()?;
                    if n > 9 { return None; }
                    parse_symbol(char::from(b'0' + n as u8))
                }
                Value::String(text) => {
                    let mut chars = text.chars();
                    let first = chars.next();
                    if chars.next().is_some() { return None; }
                    first.and_then(parse_symbol)
                }
                _ => return None,
            };
            symbols.push(symbol);
        }
        symbols
    } else { return None; };
    if symbols.len() == rows * cols { Some(symbols) } else { None }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn refs_use_one_based_indices() {
        assert_eq!(cell_refs("r1c1r2c3r1c1r5c5", 3, 3), vec![0,5]);
        assert!(cell_refs("some text",9,9).is_empty());
    }
    #[test]
    fn sector_cells_are_row_major() {
        let v=serde_json::json!({"grids":[{"top":1,"left":2,"height":2,"width":2,"title":"Area","rules":"Hello"}]});
        let s=read_sectors(&v,5,5);
        assert_eq!(s[0].cells, vec![7,8,12,13]);
    }
    #[test]
    fn compact_and_expanded_trigger_targets_are_equivalent() {
        let expanded = serde_json::json!({"triggereffect":[
            {"trigger":{"type":"cellvalue","cell":"r7c7"},
             "effect":{"type":"foglight","cells":"r1c9r2c9r3c9"}},
            {"trigger":{"type":"cellvalue","cell":"r1c1r1c2"},
             "effect":{"type":"foglight","cells":"r9c9"}}
        ]});
        let compact = serde_json::json!({"triggereffect":[
            {"trigger":{"type":"cellvalue","cell":"r7c7"},
             "effect":{"type":"foglight","ce":"r1c9r2c9r3c9"}},
            {"trigger":{"type":"cellvalue","ce":["R1C1","R1C2"]},
             "effect":{"type":"foglight","ce":["R9C9"]}}
        ]});
        for data in [expanded,compact] {
            let rules=read_triggers(&data,9,9);
            assert_eq!(rules.len(),2);
            assert_eq!(rules[0].all_correct,vec![60]);
            assert_eq!(rules[0].reveals,vec![8,17,26]);
            assert_eq!(rules[1].all_correct,vec![0,1]);
            assert_eq!(rules[1].reveals,vec![80]);
        }
    }

    #[test]
    fn invalid_trigger_members_do_not_weaken_conditions() {
        let data=serde_json::json!({"triggereffect":[
            {"trigger":{"type":"cellvalue","cell":"r1c1r10c1"},
             "effect":{"type":"foglight","ce":"r2c2"}},
            {"trigger":{"type":"cellvalue","cell":"r1c1"},
             "effect":{"type":"foglight","ce":"r2c2r2c10"}},
            {"trigger":{"type":"cellvalue","cell":"r1c1"},
             "effect":{"type":"unknown","ce":"r2c2"}}
        ]});
        assert!(read_triggers(&data,9,9).is_empty());
    }

    #[test]
    fn compact_sector_dimensions_and_title_are_preserved() {
        let meta=serde_json::json!({"grids":[{"top":8,"left":6,"w":1,"h":1,"t":"Mirror"}]});
        let sectors=read_sectors(&meta,9,9);
        assert_eq!(sectors.len(),1);
        assert_eq!(sectors[0].cells,vec![78]);
        assert_eq!(sectors[0].title,"Mirror");
    }

    #[test]
    fn solution_arrays_and_compact_solution_are_validated_by_dimensions() {
        let expected=Some(vec![Some("1".into()),Some("2".into()),None,Some("4".into())]);
        assert_eq!(read_solution(&serde_json::json!({"solution":[1,"2",null,4]}),2,2),expected);
        assert_eq!(read_solution(&serde_json::json!({"s":"1204"}),2,2),expected);
        assert!(read_solution(&serde_json::json!({"solution":[1,2,3]}),2,2).is_none());
        assert!(read_solution(&serde_json::json!({"solution":[1,2,10,4]}),2,2).is_none());
    }
    #[test]
    fn initial_light_is_zero_based() {
        let v=serde_json::json!({"foglight":[[0,0],[1,2],[20,20],[0,0]]});
        assert_eq!(read_foglight(&v,3,4),Some(vec![0,6]));
    }
}
