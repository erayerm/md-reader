#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::{
    ipc::Response,
    webview::{NewWindowResponse, WebviewWindowBuilder},
    State, Url, WebviewWindow,
};
use tauri_plugin_dialog::DialogExt;

/// The file on screen. It is the only file the UI can write to.
struct CurrentFile(Mutex<Option<PathBuf>>);

fn is_markdown(path: &Path) -> bool {
    path.extension()
        .is_some_and(|ext| ext.eq_ignore_ascii_case("md") || ext.eq_ignore_ascii_case("markdown"))
}

#[tauri::command]
fn current_file(current: State<CurrentFile>) -> Option<PathBuf> {
    current.0.lock().unwrap().clone()
}

#[tauri::command(async)]
fn pick_file(window: WebviewWindow) -> Option<PathBuf> {
    window
        .dialog()
        .file()
        .set_parent(&window)
        .add_filter("Markdown", &["md", "markdown"])
        .blocking_pick_file()?
        .into_path()
        .ok()
}

#[tauri::command(async)]
fn read_file(path: PathBuf, current: State<CurrentFile>) -> Result<Response, String> {
    if !is_markdown(&path) {
        return Err("Please choose a .md or .markdown file.".into());
    }
    let bytes = fs::read(&path).map_err(|e| format!("Could not read the file: {e}"))?;
    *current.0.lock().unwrap() = Some(path);
    Ok(Response::new(bytes))
}

// Not async: runs on the main thread so quick clicks are saved in order.
#[tauri::command]
fn save_tasks(
    expected: String,
    contents: String,
    current: State<CurrentFile>,
) -> Result<(), String> {
    let current = current.0.lock().unwrap();
    let path = current.as_ref().ok_or("No file is open.")?;
    write_tasks(path, &expected, &contents)
}

/// Overwrites the file in place, only if it still holds `expected`. A task toggle
/// never changes the length, so the file is never truncated. Files that are not
/// UTF-8 cannot match `expected` and are left alone.
fn write_tasks(path: &Path, expected: &str, contents: &str) -> Result<(), String> {
    const BOM: &[u8] = b"\xEF\xBB\xBF";
    let on_disk = fs::read(path).map_err(|e| format!("Could not save: {e}"))?;
    let bom: &[u8] = if on_disk.starts_with(BOM) { BOM } else { b"" };
    if &on_disk[bom.len()..] != expected.as_bytes() || contents.len() != expected.len() {
        return Err("Not saved: the file changed on disk or is not UTF-8. Open it again.".into());
    }
    fs::OpenOptions::new()
        .write(true)
        .open(path)
        .and_then(|mut file| file.write_all(&[bom, contents.as_bytes()].concat()))
        .map_err(|e| format!("Could not save: {e}"))
}

fn is_app_url(url: &Url) -> bool {
    matches!(url.host_str(), Some("tauri.localhost"))
        || (cfg!(debug_assertions) && url.host_str() == Some("localhost"))
}

fn open_in_browser(url: &Url) {
    if !is_app_url(url) && matches!(url.scheme(), "http" | "https" | "mailto") {
        let _ = tauri_plugin_opener::open_url(url, None::<&str>);
    }
}

fn main() {
    let file = std::env::args_os()
        .nth(1)
        .and_then(|arg| std::path::absolute(arg).ok());

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(CurrentFile(Mutex::new(file)))
        .invoke_handler(tauri::generate_handler![
            current_file,
            pick_file,
            read_file,
            save_tasks
        ])
        .setup(|app| {
            // Links must never replace the app inside its own window.
            WebviewWindowBuilder::from_config(app.handle(), &app.config().app.windows[0])?
                .on_navigation(|url| {
                    open_in_browser(url);
                    is_app_url(url)
                })
                .on_new_window(|url, _| {
                    open_in_browser(&url);
                    NewWindowResponse::Deny
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Markdown Reader");
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_file(name: &str, bytes: &[u8]) -> PathBuf {
        let path = std::env::temp_dir().join(format!("md-reader-{}-{name}", std::process::id()));
        fs::write(&path, bytes).unwrap();
        path
    }

    #[test]
    fn saves_a_toggle_and_keeps_bom_and_line_endings() {
        let path = temp_file("bom.md", b"\xEF\xBB\xBF- [ ] a\r\n");
        write_tasks(&path, "- [ ] a\r\n", "- [x] a\r\n").unwrap();
        assert_eq!(fs::read(&path).unwrap(), b"\xEF\xBB\xBF- [x] a\r\n");
        fs::remove_file(path).unwrap();
    }

    #[test]
    fn refuses_to_overwrite_a_file_it_did_not_show() {
        // Changed on disk, then Windows-1254 text that decodes lossily.
        for bytes in [&b"- [ ] new\n"[..], &b"- [ ] \xFE\n"[..]] {
            let path = temp_file("changed.md", bytes);
            assert!(write_tasks(&path, "- [ ] \u{FFFD}\n", "- [x] \u{FFFD}\n").is_err());
            assert_eq!(fs::read(&path).unwrap(), bytes);
            fs::remove_file(path).unwrap();
        }
    }

    #[test]
    fn accepts_only_markdown_files() {
        assert!(is_markdown(Path::new("a.MD")) && is_markdown(Path::new("a.markdown")));
        assert!(!is_markdown(Path::new("a.txt")) && !is_markdown(Path::new("md")));
    }
}
