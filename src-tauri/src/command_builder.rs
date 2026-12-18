use crate::models::{AppSettings, ConvertOptions, DownloadOptions};
use crate::presets::{get_preset, PresetSpec};
use std::path::{Path, PathBuf};

pub const YTDLP_PROGRESS_TEMPLATE: &str = "download:DLFORGE_PROGRESS:%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s|%(progress.status)s";

pub fn format_command_preview(args: &[String]) -> String {
    args.iter()
        .map(|arg| {
            if arg.is_empty() || arg.contains(|c: char| c.is_whitespace() || c == '"' || c == '\'')
            {
                format!("\"{}\"", arg.replace('"', "\\\""))
            } else {
                arg.clone()
            }
        })
        .collect::<Vec<_>>()
        .join(" ")
}

pub fn build_ytdlp_inspect_command(ytdlp_bin: &str, url: &str, proxy: &str) -> Vec<String> {
    let mut cmd = vec![
        ytdlp_bin.to_string(),
        "--dump-single-json".to_string(),
        "--no-warnings".to_string(),
        "--ignore-errors".to_string(),
        "--flat-playlist".to_string(),
    ];
    if !proxy.trim().is_empty() {
        cmd.push("--proxy".to_string());
        cmd.push(proxy.trim().to_string());
    }
    cmd.push("--".to_string());
    cmd.push(url.trim().to_string());
    cmd
}

pub fn build_ytdlp_download_command(
    ytdlp_bin: &str,
    options: &DownloadOptions,
    settings: &AppSettings,
    ffmpeg_bin: Option<&str>,
) -> Vec<String> {
    let out_dir = PathBuf::from(&options.output_dir);
    let tpl = if settings.filename_template.trim().is_empty() {
        "%(title)s.%(ext)s"
    } else {
        settings.filename_template.trim()
    };
    let output_pattern = out_dir.join(tpl).to_string_lossy().to_string();

    let mut cmd = vec![
        ytdlp_bin.to_string(),
        "--newline".to_string(),
        "--continue".to_string(),
        "--progress".to_string(),
        "--progress-template".to_string(),
        YTDLP_PROGRESS_TEMPLATE.to_string(),
        "--print".to_string(),
        "after_move:DLFORGE_OUTPUT:%(filepath)s".to_string(),
    ];

    if let Some(ff) = ffmpeg_bin {
        if !ff.trim().is_empty() {
            if let Some(parent) = Path::new(ff).parent() {
                cmd.push("--ffmpeg-location".to_string());
                cmd.push(parent.to_string_lossy().to_string());
            }
        }
    }

    if options.mode == "audio" {
        cmd.push("-f".to_string());
        cmd.push("bestaudio/best".to_string());
        cmd.push("-x".to_string());
        let afmt = if options.audio_format.trim().is_empty() {
            "mp3"
        } else {
            options.audio_format.trim()
        };
        cmd.push("--audio-format".to_string());
        cmd.push(afmt.to_string());
        cmd.push("--audio-quality".to_string());
        if afmt == "flac" || options.audio_quality == "best" || options.audio_quality.is_empty() {
            cmd.push("0".to_string());
        } else {
            cmd.push(options.audio_quality.trim().to_string());
        }
    } else {
        // Video mode: smart resolution & container sorting
        cmd.push("-f".to_string());
        cmd.push("bv*+ba/b".to_string());

        let container = if options.video_container == "mkv" {
            "mkv"
        } else {
            "mp4"
        };

        let mut sort_parts: Vec<String> = Vec::new();
        let q = options.video_quality.trim();
        if !q.is_empty() && q != "best" {
            sort_parts.push(format!("res:{}", q));
        } else {
            sort_parts.push("res".to_string());
        }
        if container == "mp4" {
            sort_parts.push("ext:mp4:m4a".to_string());
        }
        cmd.push("-S".to_string());
        cmd.push(sort_parts.join(","));

        cmd.push("--merge-output-format".to_string());
        cmd.push(container.to_string());

        // Subtitles (video mode only)
        let sub_lang = options.subtitle_lang.trim();
        if !sub_lang.is_empty() && sub_lang != "none" {
            if options.subtitle_is_auto {
                cmd.push("--write-auto-subs".to_string());
                cmd.push("--write-subs".to_string());
            } else {
                cmd.push("--write-subs".to_string());
            }
            cmd.push("--sub-langs".to_string());
            cmd.push(sub_lang.to_string());
            cmd.push("--convert-subs".to_string());
            cmd.push("srt".to_string());
            if options.embed_subtitles {
                cmd.push("--embed-subs".to_string());
            }
        }
    }

    cmd.push("-o".to_string());
    cmd.push(output_pattern);

    if options.is_playlist {
        cmd.push("--yes-playlist".to_string());
        if !options.playlist_items.trim().is_empty() {
            cmd.push("--playlist-items".to_string());
            cmd.push(options.playlist_items.trim().to_string());
        }
    } else {
        cmd.push("--no-playlist".to_string());
    }

    if settings.embed_thumbnail {
        cmd.push("--embed-thumbnail".to_string());
    }
    if settings.embed_metadata {
        cmd.push("--embed-metadata".to_string());
    }
    if !settings.proxy.trim().is_empty() {
        cmd.push("--proxy".to_string());
        cmd.push(settings.proxy.trim().to_string());
    }

    cmd.push("--".to_string());
    cmd.push(options.url.trim().to_string());
    cmd
}

pub fn resolve_convert_output_path(options: &ConvertOptions, preset: &PresetSpec) -> PathBuf {
    let input_path = PathBuf::from(&options.input_path);
    let out_dir = if options.output_dir.trim().is_empty() {
        input_path
            .parent()
            .map(Path::to_path_buf)
            .unwrap_or_else(|| PathBuf::from("."))
    } else {
        PathBuf::from(options.output_dir.trim())
    };

    let stem = input_path
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "output".to_string());

    let mut candidate = out_dir.join(format!("{}_{}.{}", stem, preset.id, preset.extension));

    if candidate == input_path {
        candidate = out_dir.join(format!("{}_converted.{}", stem, preset.extension));
    }

    if !options.overwrite && candidate.exists() {
        let base_stem = candidate
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| stem.clone());
        let mut counter = 1u32;
        loop {
            let trial = out_dir.join(format!("{} ({}).{}", base_stem, counter, preset.extension));
            if !trial.exists() {
                candidate = trial;
                break;
            }
            counter += 1;
        }
    }
    candidate
}

fn parse_bitrate_kbps(bitrate: &str, default_val: u32) -> u32 {
    let cleaned = bitrate.trim().to_lowercase();
    let num = cleaned.trim_end_matches('k');
    num.parse::<f64>()
        .ok()
        .map(|v| (v.round() as u32).max(32))
        .unwrap_or(default_val)
}

pub fn calculate_target_video_bitrate_kbps(
    target_size_mb: f64,
    duration_sec: f64,
    audio_bitrate_kbps: u32,
) -> u32 {
    if duration_sec <= 0.0 || target_size_mb <= 0.0 {
        return 1000;
    }
    let total_kilobits = target_size_mb * 8.0 * 1024.0 * 0.95;
    let total_kbps = total_kilobits / duration_sec;
    let video_kbps = (total_kbps - audio_bitrate_kbps as f64).round() as i64;
    video_kbps.max(100) as u32
}

pub fn build_ffmpeg_convert_command(
    ffmpeg_bin: &str,
    options: &ConvertOptions,
    duration_sec: Option<f64>,
    output_path: &Path,
) -> Vec<String> {
    let preset = get_preset(&options.preset_id);
    let mut cmd = vec![
        ffmpeg_bin.to_string(),
        "-hide_banner".to_string(),
        "-nostats".to_string(),
        "-progress".to_string(),
        "pipe:1".to_string(),
        if options.overwrite { "-y" } else { "-n" }.to_string(),
        "-i".to_string(),
        options.input_path.clone(),
    ];

    if let Some(vcodec) = preset.video_codec {
        cmd.push("-c:v".to_string());
        cmd.push(vcodec.to_string());
    }

    if preset.category == "video" {
        if options.compression_mode == "target_size" && preset.supports_target_size {
            let br_str = if !options.audio_bitrate.is_empty() {
                options.audio_bitrate.as_str()
            } else {
                preset.default_audio_bitrate.unwrap_or("128k")
            };
            let audio_kbps = parse_bitrate_kbps(br_str, 128);
            let dur = duration_sec.filter(|d| *d > 0.0).unwrap_or(60.0);
            let video_kbps =
                calculate_target_video_bitrate_kbps(options.target_size_mb, dur, audio_kbps);
            cmd.extend([
                "-b:v".to_string(),
                format!("{}k", video_kbps),
                "-maxrate".to_string(),
                format!("{}k", (video_kbps as f64 * 1.5).round() as u32),
                "-bufsize".to_string(),
                format!("{}k", video_kbps * 2),
            ]);
        } else if preset.supports_crf {
            let crf_val = if options.compression_mode == "crf" {
                options.crf
            } else {
                preset.default_crf.unwrap_or(23)
            };
            cmd.push("-crf".to_string());
            cmd.push(crf_val.to_string());
        }
    }

    if let Some(acodec) = preset.audio_codec {
        cmd.push("-c:a".to_string());
        cmd.push(acodec.to_string());
        if acodec != "copy" {
            let bitrate = if !options.audio_bitrate.trim().is_empty() {
                Some(options.audio_bitrate.trim())
            } else {
                preset.default_audio_bitrate
            };
            if let Some(br) = bitrate {
                if preset.id != "flac" {
                    cmd.push("-b:a".to_string());
                    cmd.push(br.to_string());
                }
            }
        }
    }

    if options.compression_mode == "target_size" && preset.id == "webm_vp9" {
        let mut skip_next = false;
        for &arg in preset.extra_args {
            if skip_next {
                skip_next = false;
                continue;
            }
            if arg == "-b:v" {
                skip_next = true;
                continue;
            }
            cmd.push(arg.to_string());
        }
    } else {
        for &arg in preset.extra_args {
            cmd.push(arg.to_string());
        }
    }

    cmd.push(output_path.to_string_lossy().to_string());
    cmd
}
