use crate::models::{AppSettings, HistoryRecord, TaskItem};
use chrono::Local;
use regex::Regex;
use std::collections::VecDeque;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};

pub fn get_app_data_dir() -> PathBuf {
    let dir = dirs::data_dir()
        .or_else(dirs::config_dir)
        .unwrap_or_else(|| PathBuf::from("."))
        .join("DLForge");
    let _ = fs::create_dir_all(&dir);
    dir
}

pub fn sanitize_log_text(text: &str) -> String {
    static PROXY_RE: OnceLock<Regex> = OnceLock::new();
    static TOKEN_RE: OnceLock<Regex> = OnceLock::new();

    let proxy_re = PROXY_RE.get_or_init(|| {
        Regex::new(r"(https?|socks5h?)://([^:/@\s]+):([^/@\s]+)@").expect("valid proxy regex")
    });
    let token_re = TOKEN_RE.get_or_init(|| {
        Regex::new(r"(?i)(cookie|authorization|token)\s*[:=]\s*[^\s;]+").expect("valid token regex")
    });

    let masked = proxy_re.replace_all(text, "$1://***:***@");
    token_re.replace_all(&masked, "$1=***").to_string()
}

pub struct StorageService {
    settings_path: PathBuf,
    history_path: PathBuf,
    log_path: PathBuf,
    settings: Mutex<AppSettings>,
    history: Mutex<Vec<HistoryRecord>>,
    logs: Mutex<VecDeque<String>>,
}

impl StorageService {
    pub fn new() -> Self {
        let base = get_app_data_dir();
        let settings_path = base.join("settings_v2.json");
        let history_path = base.join("history_v2.json");
        let log_path = base.join("dlforge.log");

        let settings = fs::read_to_string(&settings_path)
            .ok()
            .and_then(|s| serde_json::from_str::<AppSettings>(&s).ok())
            .unwrap_or_default();

        let history = fs::read_to_string(&history_path)
            .ok()
            .and_then(|s| serde_json::from_str::<Vec<HistoryRecord>>(&s).ok())
            .unwrap_or_default();

        Self {
            settings_path,
            history_path,
            log_path,
            settings: Mutex::new(settings),
            history: Mutex::new(history),
            logs: Mutex::new(VecDeque::with_capacity(1500)),
        }
    }

    pub fn get_settings(&self) -> AppSettings {
        self.settings.lock().unwrap().clone()
    }

    pub fn save_settings(&self, updated: AppSettings) -> Result<AppSettings, String> {
        {
            let mut guard = self.settings.lock().unwrap();
            *guard = updated.clone();
        }
        Self::atomic_write_json(&self.settings_path, &updated)?;
        Ok(updated)
    }

    pub fn upsert_history_from_task(&self, task: &TaskItem) {
        let record = HistoryRecord {
            id: task.id.clone(),
            task_type: task.task_type.clone(),
            title: task.title.clone(),
            source: task.source.clone(),
            output_dir: task.output_dir.clone(),
            output_path: task.output_path.clone().unwrap_or_default(),
            status: task.status.clone(),
            error_summary: task.error_summary.clone(),
            command_preview: task.command_preview.clone(),
            created_at: task.created_at.clone(),
            updated_at: task.updated_at.clone(),
        };

        let snapshot = {
            let mut guard = self.history.lock().unwrap();
            if let Some(existing) = guard.iter_mut().find(|r| r.id == record.id) {
                *existing = record;
            } else {
                guard.insert(0, record);
            }
            if guard.len() > 300 {
                guard.truncate(300);
            }
            guard.clone()
        };
        let _ = Self::atomic_write_json(&self.history_path, &snapshot);
    }

    pub fn list_history(&self) -> Vec<HistoryRecord> {
        self.history.lock().unwrap().clone()
    }

    pub fn clear_history(&self) -> Result<(), String> {
        let empty: Vec<HistoryRecord> = Vec::new();
        {
            let mut guard = self.history.lock().unwrap();
            guard.clear();
        }
        Self::atomic_write_json(&self.history_path, &empty)
    }

    pub fn log(&self, layer: &str, message: &str) {
        let ts = Local::now().format("%H:%M:%S");
        let sanitized = sanitize_log_text(message);
        let entry = format!("[{}] [{}] {}", ts, layer.to_uppercase(), sanitized);
        {
            let mut guard = self.logs.lock().unwrap();
            if guard.len() >= 1500 {
                guard.pop_front();
            }
            guard.push_back(entry.clone());
        }
        if let Ok(mut file) = OpenOptions::new()
            .create(true)
            .append(true)
            .open(&self.log_path)
        {
            let _ = writeln!(file, "{}", entry);
        }
    }

    pub fn get_logs(&self) -> Vec<String> {
        self.logs.lock().unwrap().iter().cloned().collect()
    }

    pub fn export_logs(&self, dest: &Path) -> Result<(), String> {
        let content = self
            .logs
            .lock()
            .unwrap()
            .iter()
            .cloned()
            .collect::<Vec<_>>()
            .join("\n");
        fs::write(dest, sanitize_log_text(&content)).map_err(|e| e.to_string())
    }

    fn atomic_write_json<T: serde::Serialize>(target: &Path, data: &T) -> Result<(), String> {
        if let Some(parent) = target.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let tmp = target.with_extension("json.tmp");
        let serialized = serde_json::to_string_pretty(data).map_err(|e| e.to_string())?;
        fs::write(&tmp, serialized).map_err(|e| e.to_string())?;
        fs::rename(&tmp, target).map_err(|e| e.to_string())
    }
}
