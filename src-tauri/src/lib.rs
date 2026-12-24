use serde::Serialize;
use base64::Engine as _;
use std::sync::Mutex;
use sudokupadx_core::{EditResult, InputCell, PencilUpdate, ProgressCheck, Puzzle, Session, Snapshot};
use tauri::State;

#[derive(Default)]
struct AppState {
    session: Mutex<Option<Session>>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct OpenResponse {
    puzzle: Puzzle,
    progress: Snapshot,
}

fn lock<'a>(state: &'a AppState) -> Result<std::sync::MutexGuard<'a, Option<Session>>, String> {
    state.session.lock().map_err(|_| "Puzzle engine lock failed.".to_owned())
}
fn with_session<T>(
    state: &AppState,
    action: impl FnOnce(&mut Session) -> Result<T, String>,
) -> Result<T, String> {
    let mut engine = lock(state)?;
    let current = engine.as_mut().ok_or("No puzzle is open.")?;
    action(current)
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct LocalizedMetadata {
    title: Option<String>,
    rules: Option<String>,
    msgcorrect: Option<String>,
}

#[tauri::command]
fn open_puzzle(
    input: String,
    localization: Option<LocalizedMetadata>,
    state: State<'_, AppState>
) -> Result<OpenResponse, String> {
    let mut puzzle = sudokupadx_core::load(&input)?;
    if let Some(locale) = localization {
        if let Some(title) = locale.title.filter(|s| !s.trim().is_empty()) {
            puzzle.title = title;
        }
        if let Some(rules) = locale.rules.filter(|s| !s.trim().is_empty()) {
            puzzle.rules = rules;
        }
        if let Some(message) = locale.msgcorrect.filter(|s| !s.trim().is_empty()) {
            puzzle.completion_text = Some(message);
        }
    }
    let result = OpenResponse { puzzle: puzzle.clone(), progress: Session::new(puzzle.clone()).snapshot() };
    *lock(&state)? = Some(Session::new(puzzle));
    Ok(result)
}
#[tauri::command]
fn update_cell(
    index: usize, mode: String, symbol: String, state: State<'_, AppState>
) -> Result<EditResult, String> {
    with_session(&state, |session| session.apply(index, &mode, &symbol))
}
#[tauri::command]
fn update_cells(
    indices: Vec<usize>, mode: String, symbol: String, state: State<'_, AppState>
) -> Result<EditResult, String> {
    with_session(&state, |session| session.apply_many(&indices, &mode, &symbol))
}
#[tauri::command]
fn update_notes(updates: Vec<PencilUpdate>, state: State<'_, AppState>) -> Result<EditResult, String> {
    with_session(&state, |session| session.apply_pencil_updates(updates))
}
#[tauri::command]
fn check_progress(state: State<'_, AppState>) -> Result<ProgressCheck, String> {
    with_session(&state, |session| Ok(session.check_progress()))
}
#[tauri::command]
fn undo(state: State<'_, AppState>) -> Result<EditResult, String> {
    with_session(&state, Session::undo)
}
#[tauri::command]
fn redo(state: State<'_, AppState>) -> Result<EditResult, String> {
    with_session(&state, Session::redo)
}
#[tauri::command]
fn restore_progress(
    cells: Vec<InputCell>, state: State<'_, AppState>
) -> Result<Snapshot, String> {
    with_session(&state, |session| session.restore(cells))
}

// Copy only the live values and original rule constraints while holding
// the mutex. Expensive level-5 verification never blocks the game's session.
#[tauri::command]
async fn hint_step(
    tier: u8, trust_notes:Option<bool>, scope_cells:Option<Vec<usize>>, state: State<'_, AppState>
) -> Result<sudokupadx_core::creator::HintResponse, String> {
    let trust=trust_notes.unwrap_or(false);
    let (n, grid, rules, notes)=with_session(&state, |session|session.hint_input_for_mode(trust))?;
    tauri::async_runtime::spawn_blocking(move || {
        let scope=scope_cells.as_deref().filter(|s|!s.is_empty());
        sudokupadx_core::creator::next_hint_scoped(
            n,&grid,&rules,tier,&notes,None,trust,scope)
    }).await.map_err(|error|format!("提示计算中断：{error}"))?
}

// Technique-focused hints use the SAME Rust solver and session snapshot as
// the normal hint. The focus only filters certified steps, never changes rules.
#[tauri::command]
async fn hint_step_focus(
    tier:u8, focus:String, trust_notes:Option<bool>, scope_cells:Option<Vec<usize>>, state:State<'_, AppState>
) -> Result<sudokupadx_core::creator::HintResponse,String> {
    let trust=trust_notes.unwrap_or(false);
    let (n,grid,rules,notes)=with_session(&state,|session|session.hint_input_for_mode(trust))?;
    tauri::async_runtime::spawn_blocking(move || {
        let scope=scope_cells.as_deref().filter(|s|!s.is_empty());
        sudokupadx_core::creator::next_hint_scoped(
            n,&grid,&rules,tier,&notes,Some(&focus),trust,scope)
    }).await.map_err(|error|format!("专项提示计算中断：{error}"))?
}

// The CPU-heavy creator runs on a worker thread, not Android's UI thread.
#[tauri::command]
async fn generate_puzzle(
    request: sudokupadx_core::creator::CreateRequest
) -> Result<sudokupadx_core::creator::CreateResponse, String> {
    tauri::async_runtime::spawn_blocking(move ||
        sudokupadx_core::creator::generate_puzzle(request)
    ).await.map_err(|error| format!("生成任务中断：{error}"))?
}

// Read only the public Logic Masters puzzle HTML, not arbitrary user-provided
// addresses. Native requests are necessary because the portal may not permit
// cross-origin browser fetches. Do not send session cookies or credentials.
#[tauri::command]
async fn fetch_logic_masters_page(puzzle_id: String) -> Result<String, String> {
    if puzzle_id.len() != 6 || !puzzle_id.bytes().all(|b| b.is_ascii_alphanumeric()) {
        return Err("Logic Masters 谜题 ID 必须为六位字母或数字".into());
    }
    let id = puzzle_id.to_ascii_uppercase();
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .redirect(reqwest::redirect::Policy::none())
        .build().map_err(|e| format!("HTTPS 客户端初始化失败: {e}"))?;
    let url = format!("https://logic-masters.de/Raetselportal/Raetsel/zeigen.php?id={id}");
    let mut response = client.get(&url).send().await
        .map_err(|e| format!("访问 Logic Masters 失败: {e}"))?;
    if !response.status().is_success() {
        return Err(format!("Logic Masters 返回 HTTP {}", response.status()));
    }
    const LIMIT: usize = 1024 * 1024;
    if response.content_length().is_some_and(|len| len > LIMIT as u64) {
        return Err("Logic Masters 页面超过 1 MiB 大小限制".into());
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await
        .map_err(|e| format!("读取 Logic Masters 页面失败: {e}"))? {
        if bytes.len() + chunk.len() > LIMIT {
            return Err("Logic Masters 页面超过 1 MiB 大小限制".into());
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

// Query the official LMD advanced-search endpoint. The server performs the
// keyword filtering; clients fetch only one 20-item page at a time.
#[tauri::command]
async fn search_logic_masters(query: String, start: u32, sort: String) -> Result<String, String> {
    if query.chars().count() > 100 || query.contains('\0') {
        return Err("Logic Masters 搜索关键词过长或无效".into());
    }
    if start > 20_000 || start % 20 != 0 {
        return Err("Logic Masters 搜索页码无效".into());
    }
    if !matches!(sort.as_str(), "neu" | "schoen" | "leicht") {
        return Err("Logic Masters 排序方式无效".into());
    }
    let mut url = reqwest::Url::parse(
        "https://logic-masters.de/Raetselportal/Suche/erweitert.php"
    ).map_err(|e| e.to_string())?;
    {
        let mut params = url.query_pairs_mut();
        params.append_pair("chlang", "en");
        params.append_pair("sort", &sort);
        if !query.trim().is_empty() {
            params.append_pair("skname", "x");
            params.append_pair("sktext", "x");
            params.append_pair("suchtext", query.trim());
        }
        if start > 0 {
            params.append_pair("start", &start.to_string());
        }
    }
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(20))
        .redirect(reqwest::redirect::Policy::none())
        .build().map_err(|e| e.to_string())?;
    let mut response = client.get(url).send().await
        .map_err(|e| format!("检索 Logic Masters 失败: {e}"))?;
    if !response.status().is_success() {
        return Err(format!("Logic Masters 搜索返回 HTTP {}", response.status()));
    }
    const MAX_PAGE: usize = 1024 * 1024;
    if response.content_length().is_some_and(|len| len > MAX_PAGE as u64) {
        return Err("搜索结果超过大小限制".into());
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await
        .map_err(|e| format!("读取 Logic Masters 搜索结果失败: {e}"))? {
        if bytes.len() + chunk.len() > MAX_PAGE {
            return Err("搜索结果超过大小限制".into());
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}


// WPF/ropeko metadata uses two fixed endpoints. PDF links, however, may
// point to public historical archives outside gp.worldpuzzle.org.
// Keep no redirects, no credentials and a strict download size limit.
async fn read_wpf_url(url: reqwest::Url, limit: usize) -> Result<Vec<u8>, String> {
    let client=reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .redirect(reqwest::redirect::Policy::none())
        .build().map_err(|e| format!("WPF HTTPS 客户端失败: {e}"))?;
    let mut response=client.get(url).send().await
        .map_err(|e| format!("请求 WPF 失败: {e}"))?;
    if !response.status().is_success() {
        return Err(format!("WPF 服务器返回 HTTP {}",response.status()));
    }
    if response.content_length().is_some_and(|len|len>limit as u64) {
        return Err("WPF 数据超过大小限制".into());
    }
    let mut bytes=Vec::new();
    while let Some(chunk)=response.chunk().await.map_err(|e| format!("读取 WPF 文件失败: {e}"))? {
        if bytes.len()+chunk.len()>limit {return Err("WPF 数据超过大小限制".into());}
        bytes.extend_from_slice(&chunk);
    }
    Ok(bytes)
}

#[tauri::command]
async fn fetch_wpf_index() -> Result<String,String> {
    let url=reqwest::Url::parse("https://logic-puzzles.ropeko.ch/php/db/search.php")
        .map_err(|e|e.to_string())?;
    let bytes=read_wpf_url(url,4*1024*1024).await?;
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

#[tauri::command]
async fn fetch_wpf_type(puzzle_id:u16) -> Result<String,String> {
    if puzzle_id==0||puzzle_id>2000 {return Err("WPF 题型编号无效".into());}
    let url=reqwest::Url::parse(&format!(
        "https://logic-puzzles.ropeko.ch/php/db/puzzle.php?id={puzzle_id}"
    )).map_err(|e|e.to_string())?;
    let bytes=read_wpf_url(url,1024*1024).await?;
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

// Match the client-side URL rules, but independently validate inside the
// Android native command. This is a downloader, not a generic network proxy.
// Accept URLs ending in .pdf from public HTTP(S) domains, including older
// WPF reference hosts outside the GP archive.
fn parse_wpf_pdf_url(raw:&str) -> Result<reqwest::Url,String> {
    let lower=raw.to_ascii_lowercase();
    if raw.is_empty() || raw.len()>2048 || raw.trim()!=raw ||
       raw.bytes().any(|b|b.is_ascii_control()) ||
       !lower.ends_with(".pdf") ||
       ["%2f","%5c","%2e"].iter().any(|part|lower.contains(part)) {
        return Err("仅支持以 .pdf 结尾的公开 HTTP(S) 链接".into());
    }
    let url=reqwest::Url::parse(raw).map_err(|_|"WPF PDF 地址无效".to_owned())?;
    let host=url.host_str().ok_or("PDF 地址缺少有效主机名")?;
    let hostname=host.trim_end_matches('.').to_ascii_lowercase();
    let local=matches!(hostname.as_str(),"localhost"|"local"|"internal"|"test"|"invalid") ||
        [".localhost",".local",".internal",".test",".invalid"]
            .iter().any(|suffix|hostname.ends_with(suffix));
    if !matches!(url.scheme(),"https"|"http") || local ||
       hostname.starts_with('[') || hostname.parse::<std::net::IpAddr>().is_ok() ||
       url.port().is_some() || !url.username().is_empty() || url.password().is_some() ||
       url.query().is_some() || url.fragment().is_some() ||
       !url.path().to_ascii_lowercase().ends_with(".pdf") {
        return Err("仅支持以 .pdf 结尾的公开 HTTP(S) 链接".into());
    }
    Ok(url)
}

#[tauri::command]
async fn fetch_wpf_pdf(url:String) -> Result<String,String> {
    let url=parse_wpf_pdf_url(&url)?;
    let bytes=read_wpf_url(url,24*1024*1024).await?;
    if !bytes.starts_with(b"%PDF-") {return Err("WPF 链接返回的不是 PDF 文件".into());}
    // Base64 avoids transferring a very large JSON array of byte integers
    // through the Android JS/Rust IPC bridge for multi-page competition PDFs.
    Ok(base64::engine::general_purpose::STANDARD.encode(bytes))
}

#[cfg(test)]
mod wpf_pdf_url_tests {
    use super::parse_wpf_pdf_url;

    #[test]
    fn any_public_pdf_host_and_folder_are_accepted() {
        for input in [
            "https://gp.worldpuzzle.org/sites/default/files/Puzzles/2025/2025_SudokuRound4.pdf",
            "https://files.some-federation.org/archive/2020/sudoku.pdf",
            "https://example.org/competition/PUZZLE.PDF",
            "http://archive.example.net/old%20contest.pdf",
        ] {
            assert_eq!(parse_wpf_pdf_url(input).unwrap().as_str(),input);
        }
    }

    #[test]
    fn invalid_or_private_resource_urls_are_rejected() {
        for input in [
            "file:///data/local/puzzle.pdf",
            "ftp://example.org/puzzle.pdf",
            "https://example.org/puzzle.pdf?download=1",
            "https://example.org/puzzle.pdf#page=2",
            "https://example.org/not-a-pdf.png",
            "https://example.org/puzzle.pdf/other",
            "https://localhost/test.pdf",
            "http://127.0.0.1/test.pdf",
            "http://192.168.1.2/test.pdf",
            "https://[::1]/test.pdf",
            "https://example.org:8443/test.pdf",
            "https://user:pass@example.org/test.pdf",
            "https://example.org/%2e%2e/private.pdf",
        ] {
            assert!(parse_wpf_pdf_url(input).is_err(),"{input}");
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![
            open_puzzle, update_cell, update_cells, update_notes, check_progress, hint_step, hint_step_focus, undo, redo, restore_progress, generate_puzzle, fetch_logic_masters_page, search_logic_masters,
            fetch_wpf_index, fetch_wpf_type, fetch_wpf_pdf
        ])
        .run(tauri::generate_context!())
        .expect("Failed to start SudokuPad X");
}
