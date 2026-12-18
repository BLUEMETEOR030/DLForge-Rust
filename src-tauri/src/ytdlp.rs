use crate::command_builder::build_ytdlp_inspect_command;
use crate::models::{MediaInfo, SubtitleTrack};
use serde_json::Value;
use std::collections::BTreeSet;
use std::process::Stdio;
use tokio::process::Command;

fn parse_note_tier(note: &str) -> Option<u32> {
    let trimmed = note.trim();
    let digits: String = trimmed.chars().take_while(|c| c.is_ascii_digit()).collect();
    if digits.is_empty() {
        return None;
    }
    let rest = &trimmed[digits.len()..];
    if !rest.starts_with('p') && !rest.starts_with('P') {
        return None;
    }
    let val = digits.parse::<u32>().ok()?;
    Some(normalize_height_to_tier(val))
}

fn normalize_height_to_tier(effective_h: u32) -> u32 {
    if effective_h >= 2000 {
        2160
    } else if effective_h >= 1350 {
        1440
    } else if effective_h >= 960 {
        1080
    } else if effective_h >= 640 {
        720
    } else if effective_h >= 420 {
        480
    } else if effective_h >= 300 {
        360
    } else {
        240
    }
}

fn lang_priority(lang: &str) -> usize {
    let lower = lang.to_lowercase();
    let priorities = [
        "zh-tw", "zh-hant", "zh-hk", "zh", "zh-cn", "zh-hans", "en", "en-us", "en-gb", "ja", "ko",
    ];
    priorities
        .iter()
        .position(|&p| lower == p || lower.starts_with(&format!("{}-", p)))
        .unwrap_or(999)
}

fn extract_subtitles_from_map(map_val: Option<&Value>, is_auto: bool) -> Vec<SubtitleTrack> {
    let Some(obj) = map_val.and_then(|v| v.as_object()) else {
        return Vec::new();
    };
    let mut tracks = Vec::new();
    for (lang, arr_val) in obj {
        if lang == "live_chat" {
            continue;
        }
        let Some(arr) = arr_val.as_array() else {
            continue;
        };
        if arr.is_empty() {
            continue;
        }
        let name = arr
            .iter()
            .find_map(|item| item.get("name").and_then(|n| n.as_str()))
            .unwrap_or(lang.as_str())
            .trim()
            .to_string();

        tracks.push(SubtitleTrack {
            lang: lang.clone(),
            name,
            is_auto,
        });
    }
    tracks.sort_by(|a, b| {
        lang_priority(&a.lang)
            .cmp(&lang_priority(&b.lang))
            .then_with(|| a.lang.cmp(&b.lang))
    });
    tracks
}

pub fn parse_ytdlp_json(data: &Value, fallback_url: &str) -> MediaInfo {
    let is_playlist = data.get("_type").and_then(|v| v.as_str()) == Some("playlist")
        || data.get("entries").and_then(|v| v.as_array()).is_some();

    let playlist_count = if is_playlist {
        data.get("entries")
            .and_then(|v| v.as_array())
            .map(|a| a.iter().filter(|e| e.is_object()).count())
            .unwrap_or(0)
    } else {
        0
    };

    let mut heights_set = BTreeSet::new();
    if !is_playlist {
        if let Some(formats) = data.get("formats").and_then(|v| v.as_array()) {
            for fmt in formats {
                let vcodec = fmt
                    .get("vcodec")
                    .and_then(|v| v.as_str())
                    .unwrap_or("none");
                if vcodec == "none" {
                    continue;
                }

                let note = fmt
                    .get("format_note")
                    .and_then(|v| v.as_str())
                    .unwrap_or("");
                if let Some(tier) = parse_note_tier(note) {
                    if tier >= 360 {
                        heights_set.insert(tier);
                    }
                    continue;
                }

                let w = fmt.get("width").and_then(|v| v.as_u64()).map(|n| n as u32);
                let h = fmt.get("height").and_then(|v| v.as_u64()).map(|n| n as u32);
                let effective_h = match (w, h) {
                    (Some(width), Some(height)) if width >= height => {
                        height.max((width * 9) / 16)
                    }
                    (Some(width), Some(height)) if height > width => width,
                    (None, Some(height)) => height,
                    (Some(width), None) => (width * 9) / 16,
                    _ => 0,
                };
                if effective_h >= 300 {
                    let tier = normalize_height_to_tier(effective_h);
                    if tier >= 360 {
                        heights_set.insert(tier);
                    }
                }
            }
        }
    }

    let available_heights: Vec<u32> = heights_set.into_iter().rev().collect();
    let max_height = available_heights.first().copied();

    let mut subtitles = Vec::new();
    if !is_playlist {
        subtitles.extend(extract_subtitles_from_map(data.get("subtitles"), false));
        subtitles.extend(extract_subtitles_from_map(
            data.get("automatic_captions"),
            true,
        ));
    }

    let mut thumbnail = data
        .get("thumbnail")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    if thumbnail.is_empty() {
        if let Some(thumbs) = data.get("thumbnails").and_then(|v| v.as_array()) {
            if let Some(last) = thumbs.last() {
                thumbnail = last
                    .get("url")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string();
            }
        }
    }
    if thumbnail.is_empty() && is_playlist {
        if let Some(first_entry) = data
            .get("entries")
            .and_then(|v| v.as_array())
            .and_then(|a| a.first())
        {
            thumbnail = first_entry
                .get("thumbnail")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
        }
    }

    let title = data
        .get("title")
        .and_then(|v| v.as_str())
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(fallback_url)
        .to_string();

    let uploader = data
        .get("uploader")
        .and_then(|v| v.as_str())
        .or_else(|| data.get("channel").and_then(|v| v.as_str()))
        .unwrap_or("")
        .to_string();

    let duration = data.get("duration").and_then(|v| v.as_f64());
    let webpage_url = data
        .get("webpage_url")
        .and_then(|v| v.as_str())
        .unwrap_or(fallback_url)
        .to_string();

    MediaInfo {
        url: webpage_url,
        title,
        duration,
        uploader,
        thumbnail_url: thumbnail,
        is_playlist,
        playlist_count,
        available_heights,
        max_height,
        subtitles,
    }
}

pub async fn inspect_url(ytdlp_bin: &str, url: &str, proxy: &str) -> Result<MediaInfo, String> {
    let args = build_ytdlp_inspect_command(ytdlp_bin, url, proxy);
    let mut cmd = Command::new(&args[0]);
    cmd.args(&args[1..])
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    #[cfg(target_os = "windows")]
    cmd.creation_flags(0x08000000);

    let output = tokio::time::timeout(std::time::Duration::from_secs(35), cmd.output())
        .await
        .map_err(|_| "Timed out while inspecting URL.".to_string())?
        .map_err(|e| format!("Failed to start yt-dlp: {}", e))?;

    let stdout_str = String::from_utf8_lossy(&output.stdout);
    let stderr_str = String::from_utf8_lossy(&output.stderr);

    if !output.status.success() && stdout_str.trim().is_empty() {
        return Err(stderr_str.trim().to_string());
    }

    let mut parsed_json: Option<Value> = None;
    for line in stdout_str.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with('{') {
            if let Ok(val) = serde_json::from_str::<Value>(trimmed) {
                parsed_json = Some(val);
                break;
            }
        }
    }
    if parsed_json.is_none() {
        parsed_json = serde_json::from_str::<Value>(stdout_str.trim()).ok();
    }

    let json_val = parsed_json.ok_or_else(|| {
        if !stderr_str.trim().is_empty() {
            stderr_str.trim().to_string()
        } else {
            "Failed to parse yt-dlp metadata JSON.".to_string()
        }
    })?;

    Ok(parse_ytdlp_json(&json_val, url))
}
