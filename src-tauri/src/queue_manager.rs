use crate::command_builder::{
    build_ffmpeg_convert_command, build_ytdlp_download_command, format_command_preview,
    resolve_convert_output_path,
};
use crate::dependency_manager::resolve_tool_path;
use crate::error_explainer::explain_error;
use crate::models::{
    utc_now_iso, ConvertOptions, DownloadOptions, TaskItem, TaskProgress, TaskStatus, TaskType,
};
use crate::presets::get_preset;
use crate::progress_parser::{parse_ytdlp_line, parse_ytdlp_output_line, FFmpegProgressParser};
use crate::storage::StorageService;
use serde_json::Value;
use std::collections::HashMap;
use std::fs;
use std::path::Path;
use std::process::Stdio;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command;
use tokio::sync::watch;
use uuid::Uuid;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum StopReason {
    None,
    Pause,
    Cancel,
}

pub struct QueueManager {
    storage: Arc<StorageService>,
    tasks: Mutex<Vec<TaskItem>>,
    stop_senders: Mutex<HashMap<String, watch::Sender<StopReason>>>,
}

impl QueueManager {
    pub fn new(storage: Arc<StorageService>) -> Arc<Self> {
        Arc::new(Self {
            storage,
            tasks: Mutex::new(Vec::new()),
            stop_senders: Mutex::new(HashMap::new()),
        })
    }

    pub fn list_tasks(&self) -> Vec<TaskItem> {
        self.tasks.lock().unwrap().clone()
    }

    pub fn enqueue_download(
        self: &Arc<Self>,
        app: &AppHandle,
        options: DownloadOptions,
        title: String,
    ) -> TaskItem {
        let now = utc_now_iso();
        let display_title = if title.trim().is_empty() {
            options.url.clone()
        } else {
            title.trim().to_string()
        };
        let task = TaskItem {
            id: Uuid::new_v4().simple().to_string()[..12].to_string(),
            task_type: TaskType::Download,
            title: display_title,
            source: options.url.clone(),
            output_dir: options.output_dir.clone(),
            output_path: None,
            status: TaskStatus::Queued,
            progress: TaskProgress::default(),
            command_preview: String::new(),
            error_summary: String::new(),
            error_suggestion: String::new(),
            raw_log: String::new(),
            created_at: now.clone(),
            updated_at: now,
            download_options: Some(options),
            convert_options: None,
        };
        {
            let mut guard = self.tasks.lock().unwrap();
            guard.insert(0, task.clone());
        }
        self.emit_tasks(app);
        self.schedule(app);
        task
    }

    pub fn enqueue_convert(
        self: &Arc<Self>,
        app: &AppHandle,
        options: ConvertOptions,
        title: String,
    ) -> TaskItem {
        let now = utc_now_iso();
        let display_title = if title.trim().is_empty() {
            Path::new(&options.input_path)
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_else(|| options.input_path.clone())
        } else {
            title.trim().to_string()
        };
        let out_dir = if options.output_dir.trim().is_empty() {
            Path::new(&options.input_path)
                .parent()
                .map(|p| p.to_string_lossy().to_string())
                .unwrap_or_else(|| ".".to_string())
        } else {
            options.output_dir.clone()
        };

        let task = TaskItem {
            id: Uuid::new_v4().simple().to_string()[..12].to_string(),
            task_type: TaskType::Convert,
            title: display_title,
            source: options.input_path.clone(),
            output_dir: out_dir,
            output_path: None,
            status: TaskStatus::Queued,
            progress: TaskProgress::default(),
            command_preview: String::new(),
            error_summary: String::new(),
            error_suggestion: String::new(),
            raw_log: String::new(),
            created_at: now.clone(),
            updated_at: now,
            download_options: None,
            convert_options: Some(options),
        };
        {
            let mut guard = self.tasks.lock().unwrap();
            guard.insert(0, task.clone());
        }
        self.emit_tasks(app);
        self.schedule(app);
        task
    }

    pub fn pause_task(self: &Arc<Self>, app: &AppHandle, task_id: &str) -> bool {
        let mut paused_queued = false;
        {
            let mut guard = self.tasks.lock().unwrap();
            if let Some(task) = guard.iter_mut().find(|t| t.id == task_id) {
                if task.task_type != TaskType::Download {
                    return false;
                }
                if task.status == TaskStatus::Queued {
                    task.status = TaskStatus::Paused;
                    task.updated_at = utc_now_iso();
                    paused_queued = true;
                } else if task.status != TaskStatus::Running {
                    return false;
                }
            } else {
                return false;
            }
        }

        if paused_queued {
            self.emit_tasks(app);
            return true;
        }

        if let Some(tx) = self.stop_senders.lock().unwrap().get(task_id) {
            let _ = tx.send(StopReason::Pause);
            return true;
        }
        false
    }

    pub fn resume_task(self: &Arc<Self>, app: &AppHandle, task_id: &str) -> bool {
        {
            let mut guard = self.tasks.lock().unwrap();
            let Some(task) = guard.iter_mut().find(|t| t.id == task_id) else {
                return false;
            };
            if task.status != TaskStatus::Paused {
                return false;
            }
            task.status = TaskStatus::Queued;
            task.updated_at = utc_now_iso();
        }
        self.emit_tasks(app);
        self.schedule(app);
        true
    }

    pub fn cancel_task(self: &Arc<Self>, app: &AppHandle, task_id: &str) -> bool {
        let mut cancelled_inactive: Option<TaskItem> = None;
        {
            let mut guard = self.tasks.lock().unwrap();
            if let Some(task) = guard.iter_mut().find(|t| t.id == task_id) {
                if matches!(task.status, TaskStatus::Queued | TaskStatus::Paused) {
                    task.status = TaskStatus::Cancelled;
                    task.updated_at = utc_now_iso();
                    cancelled_inactive = Some(task.clone());
                } else if task.status != TaskStatus::Running {
                    return false;
                }
            } else {
                return false;
            }
        }

        if let Some(t) = cancelled_inactive {
            self.storage.upsert_history_from_task(&t);
            self.emit_tasks(app);
            return true;
        }

        if let Some(tx) = self.stop_senders.lock().unwrap().get(task_id) {
            let _ = tx.send(StopReason::Cancel);
            return true;
        }
        false
    }

    pub fn retry_task(self: &Arc<Self>, app: &AppHandle, task_id: &str) -> bool {
        {
            let mut guard = self.tasks.lock().unwrap();
            let Some(task) = guard.iter_mut().find(|t| t.id == task_id) else {
                return false;
            };
            if !matches!(task.status, TaskStatus::Failed | TaskStatus::Cancelled) {
                return false;
            }
            task.status = TaskStatus::Queued;
            task.progress = TaskProgress::default();
            task.error_summary.clear();
            task.error_suggestion.clear();
            task.raw_log.clear();
            task.updated_at = utc_now_iso();
        }
        self.emit_tasks(app);
        self.schedule(app);
        true
    }

    pub fn remove_task(self: &Arc<Self>, app: &AppHandle, task_id: &str) -> bool {
        let removed = {
            let mut guard = self.tasks.lock().unwrap();
            if let Some(pos) = guard.iter().position(|t| t.id == task_id) {
                if guard[pos].status == TaskStatus::Running {
                    return false;
                }
                guard.remove(pos);
                true
            } else {
                false
            }
        };
        if removed {
            self.emit_tasks(app);
        }
        removed
    }

    pub fn clear_finished(self: &Arc<Self>, app: &AppHandle) {
        {
            let mut guard = self.tasks.lock().unwrap();
            guard.retain(|t| {
                !matches!(
                    t.status,
                    TaskStatus::Completed | TaskStatus::Failed | TaskStatus::Cancelled
                )
            });
        }
        self.emit_tasks(app);
    }

    pub fn schedule(self: &Arc<Self>, app: &AppHandle) {
        let settings = self.storage.get_settings();
        let max_workers = settings.max_concurrent_tasks.clamp(1, 16);

        let mut to_start: Vec<String> = Vec::new();
        {
            let mut guard = self.tasks.lock().unwrap();
            let running = guard
                .iter()
                .filter(|t| t.status == TaskStatus::Running)
                .count();
            let mut slots = max_workers.saturating_sub(running);
            if slots == 0 {
                return;
            }

            // Start oldest queued tasks first (from end of reversed Vec)
            for task in guard.iter_mut().rev() {
                if slots == 0 {
                    break;
                }
                if task.status == TaskStatus::Queued {
                    task.status = TaskStatus::Running;
                    task.updated_at = utc_now_iso();
                    let (tx, _rx) = watch::channel(StopReason::None);
                    self.stop_senders
                        .lock()
                        .unwrap()
                        .insert(task.id.clone(), tx);
                    to_start.push(task.id.clone());
                    slots -= 1;
                }
            }
        }

        if !to_start.is_empty() {
            self.emit_tasks(app);
            for task_id in to_start {
                let mgr = Arc::clone(self);
                let app_clone = app.clone();
                tauri::async_runtime::spawn(async move {
                    mgr.run_single_task(&app_clone, &task_id).await;
                    mgr.schedule(&app_clone);
                });
            }
        }
    }

    async fn run_single_task(self: &Arc<Self>, app: &AppHandle, task_id: &str) {
        let task_snapshot = {
            self.tasks
                .lock()
                .unwrap()
                .iter()
                .find(|t| t.id == task_id)
                .cloned()
        };
        let Some(task) = task_snapshot else {
            self.stop_senders.lock().unwrap().remove(task_id);
            return;
        };

        let mut stop_rx = {
            let guard = self.stop_senders.lock().unwrap();
            match guard.get(task_id) {
                Some(tx) => tx.subscribe(),
                None => return,
            }
        };

        let settings = self.storage.get_settings();

        match task.task_type {
            TaskType::Download => {
                let Some(dl_opts) = task.download_options.clone() else {
                    return;
                };
                let (ytdlp_opt, _) = resolve_tool_path("yt-dlp", &settings.ytdlp_path);
                let (ffmpeg_opt, _) = resolve_tool_path("ffmpeg", &settings.ffmpeg_path);

                let Some(ytdlp_bin) = ytdlp_opt else {
                    let msg = if settings.language == "zh_TW" {
                        "找不到 yt-dlp 執行檔，請至「設定」一鍵安裝。"
                    } else {
                        "yt-dlp executable is missing. Install it in Settings."
                    };
                    self.fail_task_immediately(app, task_id, msg, &settings.language);
                    self.stop_senders.lock().unwrap().remove(task_id);
                    return;
                };

                let _ = fs::create_dir_all(&dl_opts.output_dir);
                let args = build_ytdlp_download_command(
                    &ytdlp_bin,
                    &dl_opts,
                    &settings,
                    ffmpeg_opt.as_deref(),
                );
                let preview = format_command_preview(&args);
                self.set_command_preview(app, task_id, &preview);
                self.storage
                    .log("app", &format!("Start download [{}]: {}", task_id, task.title));

                let (code, reason, logs) = self
                    .spawn_and_monitor_ytdlp(app, task_id, &args, &mut stop_rx)
                    .await;
                self.finalize_task(app, task_id, code, reason, logs, &settings.language);
            }
            TaskType::Convert => {
                let Some(cv_opts) = task.convert_options.clone() else {
                    return;
                };
                let (ffmpeg_opt, _) = resolve_tool_path("ffmpeg", &settings.ffmpeg_path);
                let (ffprobe_opt, _) = resolve_tool_path("ffprobe", &settings.ffprobe_path);

                let Some(ffmpeg_bin) = ffmpeg_opt else {
                    let msg = if settings.language == "zh_TW" {
                        "找不到 FFmpeg 執行檔，請至「設定」一鍵安裝。"
                    } else {
                        "FFmpeg executable is missing. Install it in Settings."
                    };
                    self.fail_task_immediately(app, task_id, msg, &settings.language);
                    self.stop_senders.lock().unwrap().remove(task_id);
                    return;
                };

                let preset = get_preset(&cv_opts.preset_id);
                let out_path = resolve_convert_output_path(&cv_opts, preset);
                if let Some(parent) = out_path.parent() {
                    let _ = fs::create_dir_all(parent);
                }
                self.set_output_path(task_id, &out_path.to_string_lossy());

                let duration = probe_duration_sec(ffprobe_opt.as_deref(), &cv_opts.input_path).await;
                let args =
                    build_ffmpeg_convert_command(&ffmpeg_bin, &cv_opts, duration, &out_path);
                let preview = format_command_preview(&args);
                self.set_command_preview(app, task_id, &preview);
                self.storage
                    .log("app", &format!("Start convert [{}]: {}", task_id, task.title));

                let (code, reason, logs) = self
                    .spawn_and_monitor_ffmpeg(app, task_id, &args, duration, &mut stop_rx)
                    .await;
                self.finalize_task(app, task_id, code, reason, logs, &settings.language);
            }
        }

        self.stop_senders.lock().unwrap().remove(task_id);
    }

    async fn spawn_and_monitor_ytdlp(
        &self,
        app: &AppHandle,
        task_id: &str,
        args: &[String],
        stop_rx: &mut watch::Receiver<StopReason>,
    ) -> (i32, StopReason, String) {
        if *stop_rx.borrow() != StopReason::None {
            return (1, *stop_rx.borrow(), String::new());
        }

        let mut cmd = Command::new(&args[0]);
        cmd.args(&args[1..])
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        #[cfg(target_os = "windows")]
        cmd.creation_flags(0x08000000);

        let mut child = match cmd.spawn() {
            Ok(c) => c,
            Err(e) => return (1, StopReason::None, format!("Failed to spawn yt-dlp: {}", e)),
        };

        let stdout = child.stdout.take().unwrap();
        let stderr = child.stderr.take().unwrap();
        let mut out_lines = BufReader::new(stdout).lines();
        let mut err_lines = BufReader::new(stderr).lines();

        let mut log_buf: Vec<String> = Vec::new();
        let mut last_emit = Instant::now() - Duration::from_millis(100);
        let mut stop_reason = StopReason::None;
        let mut stdout_done = false;
        let mut stderr_done = false;

        while !(stdout_done && stderr_done) {
            tokio::select! {
                _ = stop_rx.changed() => {
                    let r = *stop_rx.borrow();
                    if r != StopReason::None {
                        stop_reason = r;
                        let _ = child.kill().await;
                        break;
                    }
                }
                line_res = out_lines.next_line(), if !stdout_done => {
                    match line_res {
                        Ok(Some(line)) => {
                            self.storage.log("yt-dlp", &line);
                            log_buf.push(line.clone());
                            if let Some(out_p) = parse_ytdlp_output_line(&line) {
                                self.set_output_path(task_id, &out_p);
                            }
                            if let Some(prog) = parse_ytdlp_line(&line) {
                                self.update_progress(app, task_id, prog, &mut last_emit);
                            }
                        }
                        _ => stdout_done = true,
                    }
                }
                err_res = err_lines.next_line(), if !stderr_done => {
                    match err_res {
                        Ok(Some(line)) => {
                            self.storage.log("yt-dlp", &line);
                            log_buf.push(line.clone());
                            if let Some(prog) = parse_ytdlp_line(&line) {
                                self.update_progress(app, task_id, prog, &mut last_emit);
                            }
                        }
                        _ => stderr_done = true,
                    }
                }
            }
        }

        let code = child
            .wait()
            .await
            .ok()
            .and_then(|s| s.code())
            .unwrap_or(1);
        (code, stop_reason, log_buf.join("\n"))
    }

    async fn spawn_and_monitor_ffmpeg(
        &self,
        app: &AppHandle,
        task_id: &str,
        args: &[String],
        duration_sec: Option<f64>,
        stop_rx: &mut watch::Receiver<StopReason>,
    ) -> (i32, StopReason, String) {
        if *stop_rx.borrow() != StopReason::None {
            return (1, *stop_rx.borrow(), String::new());
        }

        let mut cmd = Command::new(&args[0]);
        cmd.args(&args[1..])
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        #[cfg(target_os = "windows")]
        cmd.creation_flags(0x08000000);

        let mut child = match cmd.spawn() {
            Ok(c) => c,
            Err(e) => return (1, StopReason::None, format!("Failed to spawn ffmpeg: {}", e)),
        };

        let stdout = child.stdout.take().unwrap();
        let stderr = child.stderr.take().unwrap();
        let mut out_lines = BufReader::new(stdout).lines();
        let mut err_lines = BufReader::new(stderr).lines();

        let mut parser = FFmpegProgressParser::new(duration_sec);
        let mut log_buf: Vec<String> = Vec::new();
        let mut last_emit = Instant::now() - Duration::from_millis(100);
        let mut stop_reason = StopReason::None;
        let mut stdout_done = false;
        let mut stderr_done = false;

        while !(stdout_done && stderr_done) {
            tokio::select! {
                _ = stop_rx.changed() => {
                    let r = *stop_rx.borrow();
                    if r != StopReason::None {
                        stop_reason = r;
                        let _ = child.kill().await;
                        break;
                    }
                }
                line_res = out_lines.next_line(), if !stdout_done => {
                    match line_res {
                        Ok(Some(line)) => {
                            if let Some(prog) = parser.feed_line(&line) {
                                self.update_progress(app, task_id, prog, &mut last_emit);
                            }
                        }
                        _ => stdout_done = true,
                    }
                }
                err_res = err_lines.next_line(), if !stderr_done => {
                    match err_res {
                        Ok(Some(line)) => {
                            self.storage.log("ffmpeg", &line);
                            log_buf.push(line);
                        }
                        _ => stderr_done = true,
                    }
                }
            }
        }

        let code = child
            .wait()
            .await
            .ok()
            .and_then(|s| s.code())
            .unwrap_or(1);
        (code, stop_reason, log_buf.join("\n"))
    }

    fn set_command_preview(&self, app: &AppHandle, task_id: &str, preview: &str) {
        {
            let mut guard = self.tasks.lock().unwrap();
            if let Some(task) = guard.iter_mut().find(|t| t.id == task_id) {
                task.command_preview = preview.to_string();
            }
        }
        self.emit_tasks(app);
    }

    fn set_output_path(&self, task_id: &str, path: &str) {
        let mut guard = self.tasks.lock().unwrap();
        if let Some(task) = guard.iter_mut().find(|t| t.id == task_id) {
            task.output_path = Some(path.to_string());
        }
    }

    fn update_progress(
        &self,
        app: &AppHandle,
        task_id: &str,
        prog: TaskProgress,
        last_emit: &mut Instant,
    ) {
        let is_full = prog.percent >= 100.0;
        {
            let mut guard = self.tasks.lock().unwrap();
            if let Some(task) = guard.iter_mut().find(|t| t.id == task_id) {
                task.progress = prog;
                task.updated_at = utc_now_iso();
            }
        }
        let now = Instant::now();
        if is_full || now.duration_since(*last_emit) >= Duration::from_millis(65) {
            *last_emit = now;
            self.emit_tasks(app);
        }
    }

    fn fail_task_immediately(&self, app: &AppHandle, task_id: &str, raw_msg: &str, lang: &str) {
        let (summary, suggestion) = explain_error(raw_msg, lang);
        let mut persisted: Option<TaskItem> = None;
        {
            let mut guard = self.tasks.lock().unwrap();
            if let Some(task) = guard.iter_mut().find(|t| t.id == task_id) {
                task.status = TaskStatus::Failed;
                task.raw_log = raw_msg.to_string();
                task.error_summary = summary;
                task.error_suggestion = suggestion;
                task.updated_at = utc_now_iso();
                persisted = Some(task.clone());
            }
        }
        if let Some(t) = persisted {
            self.storage.upsert_history_from_task(&t);
        }
        self.emit_tasks(app);
    }

    fn finalize_task(
        &self,
        app: &AppHandle,
        task_id: &str,
        code: i32,
        reason: StopReason,
        raw_log: String,
        lang: &str,
    ) {
        let mut persisted: Option<TaskItem> = None;
        {
            let mut guard = self.tasks.lock().unwrap();
            if let Some(task) = guard.iter_mut().find(|t| t.id == task_id) {
                task.raw_log = raw_log;
                match reason {
                    StopReason::Pause => {
                        task.status = TaskStatus::Paused;
                    }
                    StopReason::Cancel => {
                        task.status = TaskStatus::Cancelled;
                    }
                    StopReason::None => {
                        if code == 0 {
                            task.status = TaskStatus::Completed;
                            task.progress.percent = 100.0;
                            task.progress.eta = "00:00".to_string();
                        } else {
                            let (summary, suggestion) = explain_error(&task.raw_log, lang);
                            task.status = TaskStatus::Failed;
                            task.error_summary = summary;
                            task.error_suggestion = suggestion;
                        }
                    }
                }
                task.updated_at = utc_now_iso();
                if task.status != TaskStatus::Paused {
                    persisted = Some(task.clone());
                }
            }
        }
        if let Some(t) = persisted {
            self.storage.upsert_history_from_task(&t);
        }
        self.emit_tasks(app);
    }

    fn emit_tasks(&self, app: &AppHandle) {
        let snapshot = self.list_tasks();
        let _ = app.emit("tasks-changed", snapshot);
    }
}

async fn probe_duration_sec(ffprobe_bin: Option<&str>, input_path: &str) -> Option<f64> {
    let probe = ffprobe_bin?;
    let mut cmd = Command::new(probe);
    cmd.args([
        "-v",
        "quiet",
        "-print_format",
        "json",
        "-show_format",
        input_path,
    ])
    .stdin(Stdio::null())
    .stdout(Stdio::piped())
    .stderr(Stdio::null());
    #[cfg(target_os = "windows")]
    cmd.creation_flags(0x08000000);

    let out = tokio::time::timeout(Duration::from_secs(10), cmd.output())
        .await
        .ok()?
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let val: Value = serde_json::from_slice(&out.stdout).ok()?;
    val.get("format")
        .and_then(|f| f.get("duration"))
        .and_then(|d| d.as_str())
        .and_then(|s| s.parse::<f64>().ok())
}
