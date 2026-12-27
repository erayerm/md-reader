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
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons};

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

#[tauri::command(async)]
fn confirm(window: WebviewWindow, message: String, action: String) -> bool {
    window
        .dialog()
        .message(message)
        .title("Markdown Viewer & Editor")
        .parent(&window)
        .buttons(MessageDialogButtons::OkCancelCustom(action, "Cancel".into()))
        .blocking_show()
}

// Not async: runs on the main thread so quick clicks are saved in order.
#[tauri::command]
fn save_file(
    path: PathBuf,
    expected: String,
    contents: String,
    overwrite: bool,
    current: State<CurrentFile>,
) -> Result<bool, String> {
    if current.0.lock().unwrap().as_ref() != Some(&path) {
        return Err("Not saved: another file is open.".into());
    }
    write_markdown(&path, (!overwrite).then_some(&expected), &contents)
}

/// Asks where to save, writes the text there and makes that the current file.
/// Returns nothing when the dialog is cancelled.
#[tauri::command(async)]
fn save_file_as(
    window: WebviewWindow,
    name: String,
    folder_of: Option<PathBuf>,
    contents: String,
    current: State<CurrentFile>,
) -> Result<Option<PathBuf>, String> {
    let mut dialog = window
        .dialog()
        .file()
        .set_parent(&window)
        .add_filter("Markdown", &["md", "markdown"])
        .set_file_name(name);
    if let Some(folder) = folder_of.as_deref().and_then(Path::parent) {
        dialog = dialog.set_directory(folder);
    }
    let Some(path) = dialog.blocking_save_file().and_then(|file| file.into_path().ok()) else {
        return Ok(None);
    };
    if !is_markdown(&path) {
        return Err("Not saved: the name must end with .md or .markdown.".into());
    }
    write_in_place(&path, contents.as_bytes()).map_err(|e| format!("Could not save: {e}"))?;
    *current.0.lock().unwrap() = Some(path.clone());
    Ok(Some(path))
}

/// Shortens the file only after the new text is written, so a failure never
/// empties it.
fn write_in_place(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(false)
        .open(path)?;
    file.write_all(bytes)?;
    file.set_len(bytes.len() as u64)
}

/// Writes the file in place and returns true, or returns false and leaves it
/// alone when it no longer holds `expected`. Files that are not UTF-8 are never
/// written, because the text on screen may not be all they hold.
fn write_markdown(path: &Path, expected: Option<&String>, contents: &str) -> Result<bool, String> {
    const BOM: &[u8] = b"\xEF\xBB\xBF";
    let error = |e| format!("Could not save: {e}");
    let on_disk = fs::read(path).map_err(error)?;
    let bom: &[u8] = if on_disk.starts_with(BOM) { BOM } else { b"" };
    let text = std::str::from_utf8(&on_disk[bom.len()..])
        .map_err(|_| "This file cannot be edited here because it is not UTF-8.")?;
    if expected.is_some_and(|expected| expected != text) {
        return Ok(false);
    }
    let bytes = [bom, contents.as_bytes()].concat();
    if text != contents {
        write_in_place(path, &bytes).map_err(error)?;
    } else {
        // Reports a read-only file even when there is nothing to write.
        fs::OpenOptions::new().write(true).open(path).map_err(error)?;
    }
    Ok(true)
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
            save_file,
            save_file_as,
            confirm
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
        .expect("error while running Markdown Viewer & Editor");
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
    fn saves_shorter_text_and_keeps_the_bom() {
        let path = temp_file("bom.md", b"\xEF\xBB\xBF- [ ] a\r\n");
        let shown = "- [ ] a\r\n".to_string();
        assert_eq!(write_markdown(&path, Some(&shown), "- [x]\r\n"), Ok(true));
        assert_eq!(fs::read(&path).unwrap(), b"\xEF\xBB\xBF- [x]\r\n");
        fs::remove_file(path).unwrap();
    }

    #[test]
    fn replaces_a_changed_file_only_when_told_to() {
        let path = temp_file("changed.md", b"new\n");
        let shown = "old\n".to_string();
        assert_eq!(write_markdown(&path, Some(&shown), "mine\n"), Ok(false));
        assert_eq!(fs::read(&path).unwrap(), b"new\n");
        assert_eq!(write_markdown(&path, None, "mine\n"), Ok(true));
        assert_eq!(fs::read(&path).unwrap(), b"mine\n");
        fs::remove_file(path).unwrap();
    }

    #[test]
    fn writes_new_files_and_shortens_old_ones() {
        let path = temp_file("as.md", b"a longer text\n");
        for text in ["short\n", ""] {
            write_in_place(&path, text.as_bytes()).unwrap();
            assert_eq!(fs::read(&path).unwrap(), text.as_bytes());
        }
        fs::remove_file(&path).unwrap();
        write_in_place(&path, b"new\n").unwrap();
        assert_eq!(fs::read(&path).unwrap(), b"new\n");
        fs::remove_file(path).unwrap();
    }

    #[test]
    fn never_writes_a_file_that_is_not_utf8() {
        let path = temp_file("legacy.md", b"\xFE\n");
        assert!(write_markdown(&path, None, "mine\n").is_err());
        assert_eq!(fs::read(&path).unwrap(), b"\xFE\n");
        fs::remove_file(path).unwrap();
    }

    #[test]
    fn accepts_only_markdown_files() {
        assert!(is_markdown(Path::new("a.MD")) && is_markdown(Path::new("a.markdown")));
        assert!(!is_markdown(Path::new("a.txt")) && !is_markdown(Path::new("md")));
    }
}
