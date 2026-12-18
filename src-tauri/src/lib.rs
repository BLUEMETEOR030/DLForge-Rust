pub mod command_builder;
pub mod dependency_manager;
pub mod error_explainer;
pub mod models;
pub mod presets;
pub mod progress_parser;
pub mod queue_manager;
pub mod storage;
pub mod ytdlp;

#[cfg(test)]
mod tests;

use dependency_manager::{
    check_all_tools, install_ffmpeg_suite, install_or_update_ytdlp, invalidate_tool_cache,
    resolve_tool_path,
};
use models::{
    AppSettings, ConvertOptions, DownloadOptions, HistoryRecord, MediaInfo, TaskItem, ToolStatus,
};
use queue_manager::QueueManager;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use storage::StorageService;
use tauri::{AppHandle, State};

pub struct AppState {
    pub storage: Arc<StorageService>,
    pub queue: Arc<QueueManager>,
    pub install_cancel: Mutex<Arc<AtomicBool>>,
}

#[tauri::command]
fn get_settings(state: State<'_, AppState>) -> AppSettings {
    state.storage.get_settings()
}

#[tauri::command]
fn save_settings(
    app: AppHandle,
    state: State<'_, AppState>,
    settings: AppSettings,
) -> Result<AppSettings, String> {
    invalidate_tool_cache();
    let saved = state.storage.save_settings(settings)?;
    state.queue.schedule(&app);
    Ok(saved)
}

#[tauri::command]
async fn check_tools(
    state: State<'_, AppState>,
    include_versions: bool,
) -> Result<Vec<ToolStatus>, String> {
    let settings = state.storage.get_settings();
    if include_versions {
        tokio::task::spawn_blocking(move || check_all_tools(&settings, true))
            .await
            .map_err(|e| e.to_string())
    } else {
        Ok(check_all_tools(&settings, false))
    }
}

#[tauri::command]
async fn install_tool(
    app: AppHandle,
    state: State<'_, AppState>,
    tool: String,
) -> Result<String, String> {
    let cancel_flag = Arc::new(AtomicBool::new(false));
    {
        let mut guard = state.install_cancel.lock().unwrap();
        *guard = Arc::clone(&cancel_flag);
    }

    match tool.as_str() {
        "yt-dlp" => install_or_update_ytdlp(&app, &cancel_flag).await,
        "ffmpeg" => install_ffmpeg_suite(&app, &cancel_flag).await,
        "all" => {
            let settings = state.storage.get_settings();
            let statuses = check_all_tools(&settings, false);
            let has_ytdlp = statuses
                .iter()
                .find(|s| s.name == "yt-dlp")
                .map(|s| s.available)
                .unwrap_or(false);
            let has_ffmpeg = statuses
                .iter()
                .filter(|s| s.name == "ffmpeg" || s.name == "ffprobe")
                .all(|s| s.available);

            if !has_ytdlp {
                install_or_update_ytdlp(&app, &cancel_flag).await?;
            }
            if !has_ffmpeg {
                install_ffmpeg_suite(&app, &cancel_flag).await?;
            }
            Ok("ok".to_string())
        }
        _ => Err(format!("Unknown tool: {}", tool)),
    }
}

#[tauri::command]
fn cancel_tool_install(state: State<'_, AppState>) {
    let guard = state.install_cancel.lock().unwrap();
    guard.store(true, Ordering::Relaxed);
}

#[tauri::command]
async fn inspect_media_url(state: State<'_, AppState>, url: String) -> Result<MediaInfo, String> {
    let settings = state.storage.get_settings();
    let (ytdlp_opt, _) = resolve_tool_path("yt-dlp", &settings.ytdlp_path);
    let Some(ytdlp_bin) = ytdlp_opt else {
        return Err(if settings.language == "zh_TW" {
            "尚未安裝 yt-dlp，請先點擊一鍵下載元件或至「設定」安裝。".to_string()
        } else {
            "yt-dlp is not installed yet. Please install it in Settings first.".to_string()
        });
    };

    match ytdlp::inspect_url(&ytdlp_bin, &url, &settings.proxy).await {
        Ok(info) => Ok(info),
        Err(raw_err) => {
            let (summary, suggestion) =
                error_explainer::explain_error(&raw_err, &settings.language);
            Err(format!("{} — {}", summary, suggestion))
        }
    }
}

#[tauri::command]
fn list_tasks(state: State<'_, AppState>) -> Vec<TaskItem> {
    state.queue.list_tasks()
}

#[tauri::command]
fn enqueue_download(
    app: AppHandle,
    state: State<'_, AppState>,
    options: DownloadOptions,
    title: String,
) -> TaskItem {
    state.queue.enqueue_download(&app, options, title)
}

#[tauri::command]
fn enqueue_convert(
    app: AppHandle,
    state: State<'_, AppState>,
    options: ConvertOptions,
    title: String,
) -> TaskItem {
    state.queue.enqueue_convert(&app, options, title)
}

#[tauri::command]
fn pause_task(app: AppHandle, state: State<'_, AppState>, task_id: String) -> bool {
    state.queue.pause_task(&app, &task_id)
}

#[tauri::command]
fn resume_task(app: AppHandle, state: State<'_, AppState>, task_id: String) -> bool {
    state.queue.resume_task(&app, &task_id)
}

#[tauri::command]
fn cancel_task(app: AppHandle, state: State<'_, AppState>, task_id: String) -> bool {
    state.queue.cancel_task(&app, &task_id)
}

#[tauri::command]
fn retry_task(app: AppHandle, state: State<'_, AppState>, task_id: String) -> bool {
    state.queue.retry_task(&app, &task_id)
}

#[tauri::command]
fn remove_task(app: AppHandle, state: State<'_, AppState>, task_id: String) -> bool {
    state.queue.remove_task(&app, &task_id)
}

#[tauri::command]
fn clear_finished_tasks(app: AppHandle, state: State<'_, AppState>) {
    state.queue.clear_finished(&app);
}

#[tauri::command]
fn list_history(state: State<'_, AppState>) -> Vec<HistoryRecord> {
    state.storage.list_history()
}

#[tauri::command]
fn clear_history(state: State<'_, AppState>) -> Result<(), String> {
    state.storage.clear_history()
}

#[tauri::command]
fn get_logs(state: State<'_, AppState>) -> Vec<String> {
    state.storage.get_logs()
}

#[tauri::command]
fn export_logs(state: State<'_, AppState>, dest_path: String) -> Result<(), String> {
    state.storage.export_logs(Path::new(&dest_path))
}

#[tauri::command]
fn open_in_folder(path: String) -> Result<(), String> {
    if path.trim().is_empty() {
        return Ok(());
    }
    let p = PathBuf::from(&path);
    let target = if p.exists() {
        p
    } else if let Some(parent) = p.parent() {
        parent.to_path_buf()
    } else {
        return Ok(());
    };

    #[cfg(target_os = "macos")]
    {
        if target.is_file() {
            Command::new("open")
                .arg("-R")
                .arg(&target)
                .spawn()
                .map_err(|e| e.to_string())?;
        } else {
            Command::new("open")
                .arg(&target)
                .spawn()
                .map_err(|e| e.to_string())?;
        }
    }

    #[cfg(target_os = "windows")]
    {
        if target.is_file() {
            Command::new("explorer")
                .arg(format!("/select,{}", target.to_string_lossy()))
                .spawn()
                .map_err(|e| e.to_string())?;
        } else {
            Command::new("explorer")
                .arg(&target)
                .spawn()
                .map_err(|e| e.to_string())?;
        }
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let dir = if target.is_dir() {
            target
        } else {
            target.parent().unwrap_or(Path::new(".")).to_path_buf()
        };
        Command::new("xdg-open")
            .arg(&dir)
            .spawn()
            .map_err(|e| e.to_string())?;
    }

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let storage = Arc::new(StorageService::new());
    storage.log("app", "DLForge v0.2.0 starting up");
    let queue = QueueManager::new(Arc::clone(&storage));

    let app_state = AppState {
        storage,
        queue,
        install_cancel: Mutex::new(Arc::new(AtomicBool::new(false))),
    };

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(app_state)
        .invoke_handler(tauri::generate_handler![
            get_settings,
            save_settings,
            check_tools,
            install_tool,
            cancel_tool_install,
            inspect_media_url,
            list_tasks,
            enqueue_download,
            enqueue_convert,
            pause_task,
            resume_task,
            cancel_task,
            retry_task,
            remove_task,
            clear_finished_tasks,
            list_history,
            clear_history,
            get_logs,
            export_logs,
            open_in_folder,
        ])
        .run(tauri::generate_context!())
        .expect("error while running DLForge Tauri application");
}
