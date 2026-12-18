use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

pub fn utc_now_iso() -> String {
    Utc::now().format("%Y-%m-%dT%H:%M:%SZ").to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum TaskType {
    Download,
    Convert,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum TaskStatus {
    Queued,
    Running,
    Paused,
    Completed,
    Failed,
    Cancelled,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadOptions {
    pub url: String,
    pub output_dir: String,
    /// "video" or "audio"
    pub mode: String,
    /// "best", "2160", "1440", "1080", "720", "480", "360"
    pub video_quality: String,
    /// "mp4" or "mkv"
    pub video_container: String,
    /// "mp3", "m4a", or "flac"
    pub audio_format: String,
    /// "best", "192K", or "128K"
    pub audio_quality: String,
    /// Empty string means do not download subtitles
    pub subtitle_lang: String,
    pub subtitle_is_auto: bool,
    pub embed_subtitles: bool,
    pub is_playlist: bool,
    pub playlist_items: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConvertOptions {
    pub input_path: String,
    pub output_dir: String,
    pub preset_id: String,
    /// "none", "crf", "target_size"
    pub compression_mode: String,
    pub crf: u32,
    pub target_size_mb: f64,
    pub audio_bitrate: String,
    pub overwrite: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SubtitleTrack {
    pub lang: String,
    pub name: String,
    pub is_auto: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaInfo {
    pub url: String,
    pub title: String,
    pub duration: Option<f64>,
    pub uploader: String,
    pub thumbnail_url: String,
    pub is_playlist: bool,
    pub playlist_count: usize,
    pub available_heights: Vec<u32>,
    pub max_height: Option<u32>,
    pub subtitles: Vec<SubtitleTrack>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct TaskProgress {
    pub percent: f64,
    pub speed: String,
    pub eta: String,
    pub downloaded_bytes: Option<u64>,
    pub total_bytes: Option<u64>,
    pub status_text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskItem {
    pub id: String,
    pub task_type: TaskType,
    pub title: String,
    pub source: String,
    pub output_dir: String,
    pub output_path: Option<String>,
    pub status: TaskStatus,
    pub progress: TaskProgress,
    pub command_preview: String,
    pub error_summary: String,
    pub error_suggestion: String,
    pub raw_log: String,
    pub created_at: String,
    pub updated_at: String,
    pub download_options: Option<DownloadOptions>,
    pub convert_options: Option<ConvertOptions>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryRecord {
    pub id: String,
    pub task_type: TaskType,
    pub title: String,
    pub source: String,
    pub output_dir: String,
    pub output_path: String,
    pub status: TaskStatus,
    pub error_summary: String,
    pub command_preview: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolStatus {
    pub name: String,
    pub path: Option<String>,
    pub version: String,
    pub source: String,
    pub available: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallProgressEvent {
    pub tool: String,
    pub percent: f64,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
#[serde(default)]
pub struct AppSettings {
    pub language: String,
    pub theme: String,
    pub default_download_dir: String,
    pub default_convert_dir: String,
    pub max_concurrent_tasks: usize,
    pub proxy: String,
    pub ytdlp_path: String,
    pub ffmpeg_path: String,
    pub ffprobe_path: String,
    pub filename_template: String,
    pub embed_metadata: bool,
    pub embed_thumbnail: bool,
}

impl Default for AppSettings {
    fn default() -> Self {
        let base_downloads = dirs::download_dir()
            .or_else(dirs::home_dir)
            .unwrap_or_else(|| PathBuf::from("."))
            .join("DLForge");
        let converted_dir = base_downloads.join("Converted");
        Self {
            language: "zh_TW".to_string(),
            theme: "dark".to_string(),
            default_download_dir: base_downloads.to_string_lossy().to_string(),
            default_convert_dir: converted_dir.to_string_lossy().to_string(),
            max_concurrent_tasks: 3,
            proxy: String::new(),
            ytdlp_path: String::new(),
            ffmpeg_path: String::new(),
            ffprobe_path: String::new(),
            filename_template: "%(title)s.%(ext)s".to_string(),
            embed_metadata: true,
            embed_thumbnail: false,
        }
    }
}
