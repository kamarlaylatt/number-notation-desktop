use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;

#[cfg(desktop)]
use std::path::Path;

#[cfg(desktop)]
use tauri::menu::{Menu, MenuBuilder, SubmenuBuilder};
#[cfg(desktop)]
use tauri::{Emitter, Wry};

use tauri::{AppHandle, Manager, State};

const MAX_RECENTS: usize = 10;

struct RecentFiles(Mutex<Vec<String>>);

fn recents_file_path(app: &AppHandle) -> PathBuf {
    let dir = app
        .path()
        .app_config_dir()
        .unwrap_or_else(|_| PathBuf::from("."));
    let _ = fs::create_dir_all(&dir);
    dir.join("recents.json")
}

fn load_recents(app: &AppHandle) -> Vec<String> {
    fs::read_to_string(recents_file_path(app))
        .ok()
        .and_then(|contents| serde_json::from_str(&contents).ok())
        .unwrap_or_default()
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

    let export_submenu = SubmenuBuilder::new(app, "Export")
        .text("export-pdf", "PDF…")
        .build()?;

    let file_menu = SubmenuBuilder::new(app, "File")
        .text("new", "New")
        .separator()
        .text("save", "Save")
        .text("save-as", "Save As…")
        .text("open", "Open…")
        .item(&recents_submenu)
        .separator()
        .item(&export_submenu)
        .separator()
        .text("quit", "Quit")
        .build()?;

    MenuBuilder::new(app).item(&file_menu).build()
}

#[cfg(desktop)]
fn refresh_menu(app: &AppHandle, recents: &[String]) {
    if let Ok(menu) = build_menu(app, recents) {
        let _ = app.set_menu(menu);
    }
}

#[tauri::command]
fn add_recent_file(app: AppHandle, state: State<RecentFiles>, path: String) {
    let recents = {
        let mut guard = state.0.lock().unwrap();
        guard.retain(|p| p != &path);
        guard.insert(0, path);
        guard.truncate(MAX_RECENTS);
        guard.clone()
    };
    persist_recents(&app, &recents);
    #[cfg(desktop)]
    refresh_menu(&app, &recents);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .invoke_handler(tauri::generate_handler![add_recent_file])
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
                        "export-pdf" => {
                            let _ = app_handle.emit("menu-export-pdf", ());
                        }
                        "quit" => {
                            app_handle.exit(0);
                        }
                        "clear-recents" => {
                            let state = app_handle.state::<RecentFiles>();
                            let recents = {
                                let mut guard = state.0.lock().unwrap();
                                guard.clear();
                                guard.clone()
                            };
                            persist_recents(app_handle, &recents);
                            refresh_menu(app_handle, &recents);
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
