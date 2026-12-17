use std::fs;
use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard};

#[cfg(desktop)]
use std::path::Path;

#[cfg(desktop)]
use tauri::menu::{Menu, MenuBuilder, MenuItemBuilder, SubmenuBuilder};
#[cfg(desktop)]
use tauri::{Emitter, Wry};

use tauri::{AppHandle, Manager, State};

const MAX_RECENTS: usize = 10;
/// Generous upper bound for stored paths (Linux PATH_MAX is 4096; Android
/// content:// URIs are well under this).
const MAX_PATH_LEN: usize = 4096;

/// Set at compile time from src-tauri/.env (see build.rs). Controls
/// developer-only features (currently: the "Export JSON" menu/toolbar
/// action). Falls back to "production" if .env is missing or unset.
const APP_MODE: &str = match option_env!("APP_MODE") {
    Some(m) => m,
    None => "production",
};

fn is_dev_mode() -> bool {
    APP_MODE.eq_ignore_ascii_case("development")
}

/// Exposes the build-time app mode to the frontend, so the toolbar can show
/// the same developer-only actions the native menu gates on desktop.
#[tauri::command]
fn get_app_mode() -> bool {
    is_dev_mode()
}

/// Keep in sync with MAX_SONG_FILE_BYTES in src/lib/constants.ts. Also
/// enforced independently by `decodeSongFile` in src/lib/song-file.ts, which
/// owns the `.sn` container format itself (magic header + raw DEFLATE via the
/// Web Streams API) — this constant only bounds the raw read/write below.
const MAX_SN_FILE_BYTES: usize = 1_000_000;

struct RecentFiles(Mutex<Vec<String>>);

/// A poisoned lock only means another thread panicked mid-update; the list of
/// recent paths can't be left logically invalid, so recover the inner value
/// instead of propagating the panic.
fn lock_recents(state: &RecentFiles) -> MutexGuard<'_, Vec<String>> {
    state.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

fn recents_file_path(app: &AppHandle) -> PathBuf {
    let dir = app
        .path()
        .app_config_dir()
        .unwrap_or_else(|_| PathBuf::from("."));
    let _ = fs::create_dir_all(&dir);
    dir.join("recents.json")
}

fn load_recents(app: &AppHandle) -> Vec<String> {
    let mut recents: Vec<String> = fs::read_to_string(recents_file_path(app))
        .ok()
        .and_then(|contents| serde_json::from_str(&contents).ok())
        .unwrap_or_default();
    // Defend against a tampered/corrupted recents.json.
    recents.retain(|p| !p.is_empty() && p.len() <= MAX_PATH_LEN);
    recents.truncate(MAX_RECENTS);
    recents
}

fn persist_recents(app: &AppHandle, recents: &[String]) {
    if let Ok(json) = serde_json::to_string_pretty(recents) {
        let _ = fs::write(recents_file_path(app), json);
    }
}

#[cfg(desktop)]
fn build_menu(app: &AppHandle, recents: &[String]) -> tauri::Result<Menu<Wry>> {
    let recents_submenu = if recents.is_empty() {
        SubmenuBuilder::new(app, "Recents")
            .text("no-recents", "No Recent Files")
            .build()?
    } else {
        let mut builder = SubmenuBuilder::new(app, "Recents");
        for path in recents {
            let label = Path::new(path)
                .file_name()
                .map(|n| n.to_string_lossy().into_owned())
                .unwrap_or_else(|| path.clone());
            builder = builder.text(format!("recent:{path}"), label);
        }
        builder
            .separator()
            .text("clear-recents", "Clear Recent Files")
            .build()?
    };

    let mut export_submenu_builder = SubmenuBuilder::new(app, "Export")
        .text("export-pdf", "PDF…")
        .text("export-html", "HTML…")
        .separator()
        .text("share-pdf", "Share PDF…")
        .text("share-html", "Share HTML…");
    if is_dev_mode() {
        export_submenu_builder = export_submenu_builder.separator().text("export-json", "JSON… (Dev)");
    }
    let export_submenu = export_submenu_builder.build()?;

    // Save gets a native accelerator — unlike Undo/Redo below, Ctrl+S has no
    // competing meaning inside a focused text field for it to pre-empt, so
    // there's no need for the frontend's focus-aware keydown handling those
    // two require; the OS-level shortcut can just fire the same "menu-save"
    // event `onSave` already handles (see `use-menu-events.ts`).
    let save_item = MenuItemBuilder::with_id("save", "Save")
        .accelerator("CmdOrCtrl+S")
        .build(app)?;

    let mut file_menu_builder = SubmenuBuilder::new(app, "File")
        .text("new", "New")
        .separator()
        .item(&save_item)
        .text("save-as", "Save As…")
        .text("open", "Open…")
        .text("recent-songs", "Recent Songs…")
        .item(&recents_submenu)
        .separator()
        .item(&export_submenu);
    if is_dev_mode() {
        file_menu_builder =
            file_menu_builder.text("migrate-legacy-songs", "Migrate Legacy Songs… (Dev)");
    }
    let file_menu = file_menu_builder
        .separator()
        .text("feedback", "Feedback")
        .text("support", "Support")
        .text("about", "About")
        .text("quit", "Quit")
        .build()?;

    // Deliberately no accelerators on these two. A native "CmdOrCtrl+Z" fires
    // globally and would pre-empt the focused text field's own undo inside the
    // webview; the frontend's keydown listener (use-editor-history.ts) already
    // binds the shortcut with the focus-awareness that needs. These items also
    // stay permanently enabled rather than tracking whether the undo stack is
    // empty — refresh_menu rebuilds the whole menu whenever recents change, so
    // enabled-state would have to be re-applied on every rebuild; the frontend
    // no-ops on an empty stack instead. The toolbar buttons do grey out.
    let edit_menu = SubmenuBuilder::new(app, "Edit")
        .text("undo", "Undo")
        .text("redo", "Redo")
        .build()?;

    MenuBuilder::new(app)
        .item(&file_menu)
        .item(&edit_menu)
        .build()
}

#[cfg(desktop)]
fn refresh_menu(app: &AppHandle, recents: &[String]) {
    if let Ok(menu) = build_menu(app, recents) {
        let _ = app.set_menu(menu);
    }
}

/// Shared path sanity checks for commands that take a raw path string from the
/// frontend (as opposed to one just handed back by the dialog plugin).
fn validate_path_arg(path: &str) -> Result<(), String> {
    if path.is_empty() {
        return Err("path must not be empty".into());
    }
    if path.len() > MAX_PATH_LEN {
        return Err("path too long".into());
    }
    if path.chars().any(|c| c.is_control()) {
        return Err("path contains control characters".into());
    }
    Ok(())
}

/// Reads/writes a song file straight off disk, bypassing the fs plugin's
/// dialog-granted scope entirely. Used for every desktop song-file path —
/// Open, Save/Save As, and Recents alike — never for Android, where `path` is
/// a `content://` URI that plain `std::fs` calls can't resolve at all (the fs
/// plugin's JNI bridge to `ContentResolver` is required there instead). On
/// desktop these are always real filesystem paths, so a plain Rust command
/// works and isn't subject to the fs plugin's scope, which only ever covers a
/// path for the session in which a dialog handed it back — see
/// docs/ARCHITECTURE.md's File I/O section for why that's unreliable for a
/// path remembered across sessions (e.g. from the Recents menu).
#[tauri::command]
fn read_song_file(path: String) -> Result<Vec<u8>, String> {
    let path = path.trim().to_string();
    validate_path_arg(&path)?;

    let metadata = fs::metadata(&path).map_err(|e| format!("could not open file: {e}"))?;
    if metadata.len() > MAX_SN_FILE_BYTES as u64 {
        return Err("Song file is too large.".into());
    }

    fs::read(&path).map_err(|e| format!("could not read file: {e}"))
}

/// Write-side counterpart to `read_song_file` — see its doc comment.
#[tauri::command]
fn write_song_file(path: String, bytes: Vec<u8>) -> Result<(), String> {
    let path = path.trim().to_string();
    validate_path_arg(&path)?;
    if bytes.len() > MAX_SN_FILE_BYTES {
        return Err("Song file is too large.".into());
    }

    fs::write(&path, &bytes).map_err(|e| format!("could not write file: {e}"))
}

#[tauri::command]
fn add_recent_file(app: AppHandle, state: State<RecentFiles>, path: String) -> Result<(), String> {
    // Paths normally come from the dialog plugin, but the command is callable
    // by any frontend code — reject junk before it reaches the menu or disk.
    // No existence check: Android passes content:// URIs, not file paths.
    let path = path.trim().to_string();
    validate_path_arg(&path)?;

    let recents = {
        let mut guard = lock_recents(&state);
        guard.retain(|p| p != &path);
        guard.insert(0, path);
        guard.truncate(MAX_RECENTS);
        guard.clone()
    };
    persist_recents(&app, &recents);
    #[cfg(desktop)]
    refresh_menu(&app, &recents);
    Ok(())
}

/// Full list of recent song paths, for the frontend's Recent Songs page (the
/// native "Recents" submenu builds its own list straight from Rust state, but
/// the frontend has no other way to read it).
/// Generous cap for generated HTML/PDF share temp files (song files are
/// capped much lower by `MAX_SN_FILE_BYTES`; a large chart PDF is still tiny).
const MAX_SHARE_FILE_BYTES: usize = 10_000_000;

/// Writes a generated export into the app cache directory so the native
/// share sheet (Android FileProvider / Windows / macOS) can read it without a
/// save dialog. Returns the absolute path. `filename` must be a plain
/// basename (`pdf`/`html` only) — the frontend builds it from the song title;
/// reject anything path-like rather than trusting it.
#[tauri::command]
fn write_share_file(app: AppHandle, filename: String, bytes: Vec<u8>) -> Result<String, String> {
    if bytes.len() > MAX_SHARE_FILE_BYTES {
        return Err("Export is too large to share.".into());
    }
    let not_path_like = !filename.is_empty()
        && filename.len() <= 120
        && !filename.chars().any(|c| c.is_control() || matches!(c, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|'))
        && (filename.ends_with(".pdf") || filename.ends_with(".html"));
    if !not_path_like {
        return Err("invalid share filename".into());
    }
    let cache_dir = app
        .path()
        .app_cache_dir()
        .map_err(|e| format!("could not resolve cache dir: {e}"))?;
    // Keep the source one level below the cache root: tauri-plugin-sharekit
    // copies the file into `activity.cacheDir/<basename>` as its share temp
    // file. If the source already sat directly in the cache root under that
    // same name, its output stream would truncate the input file and share a
    // 0-byte attachment (which Telegram/Messenger reject as unsupported).
    let dir = cache_dir.join("share-source");
    fs::create_dir_all(&dir).map_err(|e| format!("could not create cache dir: {e}"))?;
    let path = dir.join(&filename);
    fs::write(&path, &bytes).map_err(|e| format!("could not write share file: {e}"))?;
    Ok(path.to_string_lossy().into_owned())
}

#[tauri::command]
fn get_recent_files(state: State<RecentFiles>) -> Vec<String> {
    lock_recents(&state).clone()
}

/// Shared by the native "Clear Recent Files" menu item and the
/// `clear_recent_files` command, so both stay in sync with the same logic.
fn clear_recents_state(app: &AppHandle, state: &RecentFiles) {
    let recents = {
        let mut guard = lock_recents(state);
        guard.clear();
        guard.clone()
    };
    persist_recents(app, &recents);
    #[cfg(desktop)]
    refresh_menu(app, &recents);
}

#[tauri::command]
fn clear_recent_files(app: AppHandle, state: State<RecentFiles>) -> Result<(), String> {
    clear_recents_state(&app, &state);
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_sharekit::init())
        .invoke_handler(tauri::generate_handler![
            add_recent_file,
            get_recent_files,
            clear_recent_files,
            read_song_file,
            write_song_file,
            write_share_file,
            get_app_mode
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            let recents = load_recents(&handle);
            app.manage(RecentFiles(Mutex::new(recents.clone())));

            // Native window menus only exist on desktop; mobile has no menu bar surface.
            #[cfg(desktop)]
            {
                let menu = build_menu(&handle, &recents)?;
                app.set_menu(menu)?;

                app.on_menu_event(move |app_handle, event| {
                    let id = event.id.as_ref();

                    if let Some(path) = id.strip_prefix("recent:") {
                        let _ = app_handle.emit("menu-open-recent", path.to_string());
                        return;
                    }

                    match id {
                        "new" => {
                            let _ = app_handle.emit("menu-new", ());
                        }
                        "save" => {
                            let _ = app_handle.emit("menu-save", ());
                        }
                        "save-as" => {
                            let _ = app_handle.emit("menu-save-as", ());
                        }
                        "open" => {
                            let _ = app_handle.emit("menu-open", ());
                        }
                        "recent-songs" => {
                            let _ = app_handle.emit("menu-recent-songs", ());
                        }
                        "export-pdf" => {
                            let _ = app_handle.emit("menu-export-pdf", ());
                        }
                        "export-html" => {
                            let _ = app_handle.emit("menu-export-html", ());
                        }
                        "share-pdf" => {
                            let _ = app_handle.emit("menu-share-pdf", ());
                        }
                        "share-html" => {
                            let _ = app_handle.emit("menu-share-html", ());
                        }
                        "export-json" => {
                            let _ = app_handle.emit("menu-export-json", ());
                        }
                        "migrate-legacy-songs" => {
                            let _ = app_handle.emit("menu-migrate-legacy-songs", ());
                        }
                        "undo" => {
                            let _ = app_handle.emit("menu-undo", ());
                        }
                        "redo" => {
                            let _ = app_handle.emit("menu-redo", ());
                        }
                        "feedback" => {
                            let _ = app_handle.emit("menu-feedback", ());
                        }
                        "support" => {
                            let _ = app_handle.emit("menu-support", ());
                        }
                        "about" => {
                            let _ = app_handle.emit("menu-about", ());
                        }
                        "quit" => {
                            app_handle.exit(0);
                        }
                        "clear-recents" => {
                            let state = app_handle.state::<RecentFiles>();
                            clear_recents_state(app_handle, &state);
                        }
                        _ => {}
                    }
                });
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
