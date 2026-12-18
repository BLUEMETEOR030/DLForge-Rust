use crate::models::{AppSettings, InstallProgressEvent, ToolStatus};
use crate::storage::get_app_data_dir;
use futures_util::StreamExt;
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use tauri::{AppHandle, Emitter};

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(unix)]
use std::os::unix::fs::PermissionsExt;

fn version_cache() -> &'static Mutex<HashMap<String, String>> {
    static CACHE: OnceLock<Mutex<HashMap<String, String>>> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

pub fn invalidate_tool_cache() {
    if let Ok(mut guard) = version_cache().lock() {
        guard.clear();
    }
}

pub fn get_managed_bin_dir(create: bool) -> PathBuf {
    let dir = get_app_data_dir().join("bin");
    if create {
        let _ = fs::create_dir_all(&dir);
    }
    dir
}

pub fn exe_name(tool: &str) -> String {
    if cfg!(target_os = "windows") {
        format!("{}.exe", tool)
    } else {
        tool.to_string()
    }
}

fn is_executable_file(path: &Path) -> bool {
    if !path.is_file() {
        return false;
    }
    #[cfg(unix)]
    {
        if let Ok(meta) = path.metadata() {
            return (meta.permissions().mode() & 0o111) != 0;
        }
        false
    }
    #[cfg(not(unix))]
    {
        true
    }
}

fn make_executable(path: &Path) -> Result<(), String> {
    #[cfg(unix)]
    {
        let meta = fs::metadata(path).map_err(|e| e.to_string())?;
        let mut perms = meta.permissions();
        perms.set_mode(perms.mode() | 0o755);
        fs::set_permissions(path, perms).map_err(|e| e.to_string())?;
    }
    #[cfg(not(unix))]
    {
        let _ = path;
    }
    Ok(())
}

fn find_in_system_path(tool: &str) -> Option<PathBuf> {
    let target_name = exe_name(tool);
    if let Some(paths) = std::env::var_os("PATH") {
        for dir in std::env::split_paths(&paths) {
            let candidate = dir.join(&target_name);
            if is_executable_file(&candidate) {
                return Some(candidate);
            }
        }
    }
    #[cfg(target_os = "macos")]
    {
        for extra in ["/opt/homebrew/bin", "/usr/local/bin"] {
            let candidate = Path::new(extra).join(tool);
            if is_executable_file(&candidate) {
                return Some(candidate);
            }
        }
    }
    None
}

pub fn resolve_tool_path(tool: &str, custom_path: &str) -> (Option<String>, String) {
    if !custom_path.trim().is_empty() {
        let candidate = PathBuf::from(custom_path.trim());
        if is_executable_file(&candidate) {
            return (
                Some(candidate.to_string_lossy().to_string()),
                "custom".to_string(),
            );
        }
    }

    let managed = get_managed_bin_dir(false).join(exe_name(tool));
    if is_executable_file(&managed) {
        return (
            Some(managed.to_string_lossy().to_string()),
            "managed".to_string(),
        );
    }

    if let Some(sys_path) = find_in_system_path(tool) {
        return (
            Some(sys_path.to_string_lossy().to_string()),
            "system".to_string(),
        );
    }

    (None, "missing".to_string())
}

pub fn get_tool_version(tool: &str, exe_path: &str) -> String {
    if let Ok(guard) = version_cache().lock() {
        if let Some(cached) = guard.get(exe_path) {
            return cached.clone();
        }
    }

    let flag = if tool == "yt-dlp" {
        "--version"
    } else {
        "-version"
    };

    let mut cmd = Command::new(exe_path);
    cmd.arg(flag)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    #[cfg(target_os = "windows")]
    cmd.creation_flags(0x08000000);

    let version = cmd
        .output()
        .ok()
        .filter(|o| o.status.success())
        .map(|o| {
            String::from_utf8_lossy(&o.stdout)
                .lines()
                .next()
                .unwrap_or("")
                .trim()
                .to_string()
        })
        .unwrap_or_default();

    if !version.is_empty() {
        if let Ok(mut guard) = version_cache().lock() {
            guard.insert(exe_path.to_string(), version.clone());
        }
    }
    version
}

pub fn check_all_tools(settings: &AppSettings, include_versions: bool) -> Vec<ToolStatus> {
    let specs = [
        ("yt-dlp", settings.ytdlp_path.as_str()),
        ("ffmpeg", settings.ffmpeg_path.as_str()),
        ("ffprobe", settings.ffprobe_path.as_str()),
    ];
    let cached_snapshot = version_cache()
        .lock()
        .map(|g| g.clone())
        .unwrap_or_default();

    specs
        .into_iter()
        .map(|(name, custom)| {
            let (path, source) = resolve_tool_path(name, custom);
            let available = path.is_some();
            let version = match (&path, include_versions) {
                (Some(p), true) => get_tool_version(name, p),
                (Some(p), false) => cached_snapshot.get(p).cloned().unwrap_or_default(),
                _ => String::new(),
            };
            ToolStatus {
                name: name.to_string(),
                path,
                version,
                source,
                available,
            }
        })
        .collect()
}

fn emit_install_progress(app: &AppHandle, tool: &str, percent: f64, message: &str) {
    let _ = app.emit(
        "tool-install-progress",
        InstallProgressEvent {
            tool: tool.to_string(),
            percent,
            message: message.to_string(),
        },
    );
}

async fn download_to_file(
    url: &str,
    dest: &Path,
    cancel_flag: &Arc<AtomicBool>,
    mut on_pct: impl FnMut(f64),
) -> Result<(), String> {
    let client = reqwest::Client::builder()
        .user_agent("DLForge/0.2 (+https://github.com/yt-dlp/yt-dlp)")
        .connect_timeout(std::time::Duration::from_secs(20))
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client
        .get(url)
        .send()
        .await
        .map_err(|e| format!("Network error: {}", e))?;

    if !resp.status().is_success() {
        return Err(format!("HTTP {} while downloading {}", resp.status(), url));
    }

    let total_bytes = resp.content_length().unwrap_or(0);
    let mut downloaded: u64 = 0;
    let mut stream = resp.bytes_stream();
    let mut file = File::create(dest).map_err(|e| e.to_string())?;

    while let Some(chunk_res) = stream.next().await {
        if cancel_flag.load(Ordering::Relaxed) {
            let _ = fs::remove_file(dest);
            return Err("Download cancelled".to_string());
        }
        let chunk = chunk_res.map_err(|e| e.to_string())?;
        file.write_all(&chunk).map_err(|e| e.to_string())?;
        downloaded += chunk.len() as u64;
        if total_bytes > 0 {
            let pct = ((downloaded as f64 / total_bytes as f64) * 95.0).min(95.0);
            on_pct(pct);
        }
    }
    file.flush().map_err(|e| e.to_string())?;
    Ok(())
}

fn extract_targets_from_zip(
    zip_path: &Path,
    targets: &[&str],
    dest_dir: &Path,
) -> Result<usize, String> {
    let file = File::open(zip_path).map_err(|e| e.to_string())?;
    let mut archive = zip::ZipArchive::new(file).map_err(|e| e.to_string())?;
    let mut extracted = 0usize;

    for idx in 0..archive.len() {
        let mut entry = archive.by_index(idx).map_err(|e| e.to_string())?;
        if entry.is_dir() {
            continue;
        }
        let base_name = Path::new(entry.name())
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_default();

        if targets.iter().any(|t| *t == base_name) {
            let tmp_out = dest_dir.join(format!(".{}.tmp", base_name));
            let final_out = dest_dir.join(&base_name);
            {
                let mut out_file = File::create(&tmp_out).map_err(|e| e.to_string())?;
                io::copy(&mut entry, &mut out_file).map_err(|e| e.to_string())?;
            }
            make_executable(&tmp_out)?;
            fs::rename(&tmp_out, &final_out).map_err(|e| e.to_string())?;
            extracted += 1;
        }
    }
    Ok(extracted)
}

fn ytdlp_release_url() -> &'static str {
    if cfg!(target_os = "windows") {
        "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe"
    } else if cfg!(target_os = "macos") {
        "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_macos"
    } else {
        "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp"
    }
}

pub async fn install_or_update_ytdlp(
    app: &AppHandle,
    cancel_flag: &Arc<AtomicBool>,
) -> Result<String, String> {
    let bin_dir = get_managed_bin_dir(true);
    let target_name = exe_name("yt-dlp");
    let tmp_path = bin_dir.join(format!(".{}.download", target_name));
    let final_path = bin_dir.join(&target_name);

    emit_install_progress(app, "yt-dlp", 5.0, "Downloading yt-dlp...");
    download_to_file(ytdlp_release_url(), &tmp_path, cancel_flag, |pct| {
        emit_install_progress(app, "yt-dlp", pct, "Downloading yt-dlp...");
    })
    .await?;

    make_executable(&tmp_path)?;
    fs::rename(&tmp_path, &final_path).map_err(|e| e.to_string())?;
    invalidate_tool_cache();
    emit_install_progress(app, "yt-dlp", 100.0, "yt-dlp ready");
    Ok(final_path.to_string_lossy().to_string())
}

pub async fn install_ffmpeg_suite(
    app: &AppHandle,
    cancel_flag: &Arc<AtomicBool>,
) -> Result<String, String> {
    let bin_dir = get_managed_bin_dir(true);
    let tmp_dir = bin_dir.join(".tmp_ffmpeg_dl");
    let _ = fs::create_dir_all(&tmp_dir);

    let result = async {
        if cfg!(target_os = "windows") {
            let zip_path = tmp_dir.join("ffmpeg-release-essentials.zip");
            emit_install_progress(app, "ffmpeg", 5.0, "Downloading FFmpeg (Windows)...");
            download_to_file(
                "https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip",
                &zip_path,
                cancel_flag,
                |pct| {
                    emit_install_progress(app, "ffmpeg", pct, "Downloading FFmpeg...");
                },
            )
            .await?;

            emit_install_progress(app, "ffmpeg", 96.0, "Extracting FFmpeg...");
            let bin_dir_clone = bin_dir.clone();
            let zip_clone = zip_path.clone();
            let count = tokio::task::spawn_blocking(move || {
                extract_targets_from_zip(&zip_clone, &["ffmpeg.exe", "ffprobe.exe"], &bin_dir_clone)
            })
            .await
            .map_err(|e| e.to_string())??;

            if count < 2 {
                return Err("Archive did not contain ffmpeg.exe and ffprobe.exe".to_string());
            }
        } else if cfg!(target_os = "macos") {
            let ffmpeg_zip = tmp_dir.join("ffmpeg.zip");
            let ffprobe_zip = tmp_dir.join("ffprobe.zip");

            emit_install_progress(app, "ffmpeg", 5.0, "Downloading ffmpeg (macOS)...");
            download_to_file(
                "https://evermeet.cx/ffmpeg/getrelease/zip",
                &ffmpeg_zip,
                cancel_flag,
                |pct| {
                    emit_install_progress(app, "ffmpeg", pct * 0.5, "Downloading ffmpeg...");
                },
            )
            .await?;

            let bin_clone1 = bin_dir.clone();
            let fz_clone = ffmpeg_zip.clone();
            tokio::task::spawn_blocking(move || {
                extract_targets_from_zip(&fz_clone, &["ffmpeg"], &bin_clone1)
            })
            .await
            .map_err(|e| e.to_string())??;

            emit_install_progress(app, "ffmpeg", 52.0, "Downloading ffprobe (macOS)...");
            download_to_file(
                "https://evermeet.cx/ffmpeg/getrelease/ffprobe/zip",
                &ffprobe_zip,
                cancel_flag,
                |pct| {
                    emit_install_progress(
                        app,
                        "ffmpeg",
                        50.0 + pct * 0.45,
                        "Downloading ffprobe...",
                    );
                },
            )
            .await?;

            let bin_clone2 = bin_dir.clone();
            let pz_clone = ffprobe_zip.clone();
            tokio::task::spawn_blocking(move || {
                extract_targets_from_zip(&pz_clone, &["ffprobe"], &bin_clone2)
            })
            .await
            .map_err(|e| e.to_string())??;
        } else {
            return Err(
                "Automatic FFmpeg install is supported on macOS and Windows. On Linux, please install ffmpeg via your package manager."
                    .to_string(),
            );
        }
        Ok::<(), String>(())
    }
    .await;

    let _ = fs::remove_dir_all(&tmp_dir);
    result?;

    let ffmpeg_final = bin_dir.join(exe_name("ffmpeg"));
    let ffprobe_final = bin_dir.join(exe_name("ffprobe"));
    if !ffmpeg_final.exists() || !ffprobe_final.exists() {
        return Err("FFmpeg installation did not produce expected binaries.".to_string());
    }

    invalidate_tool_cache();
    emit_install_progress(app, "ffmpeg", 100.0, "FFmpeg ready");
    Ok(ffmpeg_final.to_string_lossy().to_string())
}
