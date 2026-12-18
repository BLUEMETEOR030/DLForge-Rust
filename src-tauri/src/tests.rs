use crate::command_builder::{build_ffmpeg_convert_command, build_ytdlp_download_command};
use crate::error_explainer::explain_error;
use crate::models::{AppSettings, ConvertOptions, DownloadOptions};
use crate::progress_parser::{parse_ytdlp_line, parse_ytdlp_output_line, FFmpegProgressParser};
use crate::storage::sanitize_log_text;
use crate::ytdlp::parse_ytdlp_json;
use serde_json::json;
use std::path::Path;

#[test]
fn test_video_and_audio_command_builder() {
    let settings = AppSettings::default();
    let video_opts = DownloadOptions {
        url: "https://example.com/watch?v=123".to_string(),
        output_dir: "/tmp/dl".to_string(),
        mode: "video".to_string(),
        video_quality: "1080".to_string(),
        video_container: "mp4".to_string(),
        audio_format: "mp3".to_string(),
        audio_quality: "best".to_string(),
        subtitle_lang: "zh-TW".to_string(),
        subtitle_is_auto: false,
        embed_subtitles: true,
        is_playlist: false,
        playlist_items: String::new(),
    };

    let cmd = build_ytdlp_download_command("yt-dlp", &video_opts, &settings, Some("/usr/bin/ffmpeg"));
    assert!(cmd.contains(&"--merge-output-format".to_string()));
    assert!(cmd.contains(&"mp4".to_string()));
    assert!(cmd.contains(&"res:1080,ext:mp4:m4a".to_string()));
    assert!(cmd.contains(&"--write-subs".to_string()));
    assert!(cmd.contains(&"--embed-subs".to_string()));
    assert!(cmd.contains(&"zh-TW".to_string()));

    let audio_opts = DownloadOptions {
        mode: "audio".to_string(),
        audio_format: "flac".to_string(),
        audio_quality: "192K".to_string(),
        ..video_opts
    };
    let acmd = build_ytdlp_download_command("yt-dlp", &audio_opts, &settings, None);
    assert!(acmd.contains(&"-x".to_string()));
    assert!(acmd.contains(&"flac".to_string()));
    assert!(acmd.contains(&"0".to_string()));
    assert!(!acmd.contains(&"--write-subs".to_string()));
}

#[test]
fn test_smart_resolution_and_subtitle_detection_no_fake_4k() {
    let payload = json!({
        "title": "1080p Max Video",
        "duration": 125.0,
        "uploader": "Creator",
        "webpage_url": "https://example.com/v",
        "formats": [
            {"format_id": "137", "vcodec": "avc1", "width": 1920, "height": 1080, "format_note": "1080p"},
            {"format_id": "136", "vcodec": "avc1", "width": 1280, "height": 720, "format_note": "720p"},
            {"format_id": "135", "vcodec": "avc1", "width": 854, "height": 480, "format_note": "480p"},
            {"format_id": "140", "vcodec": "none", "acodec": "mp4a"}
        ],
        "subtitles": {
            "zh-TW": [{"ext": "vtt", "name": "Chinese (Traditional)"}],
            "live_chat": [{"ext": "json"}]
        },
        "automatic_captions": {
            "ja": [{"ext": "vtt", "name": "Japanese"}],
            "en": [{"ext": "vtt", "name": "English"}]
        }
    });

    let info = parse_ytdlp_json(&payload, "https://example.com/v");
    assert_eq!(info.available_heights, vec![1080, 720, 480]);
    assert_eq!(info.max_height, Some(1080));
    assert!(!info.available_heights.contains(&2160));
    assert_eq!(info.subtitles.len(), 3);
    assert_eq!(info.subtitles[0].lang, "zh-TW");
    assert!(!info.subtitles[0].is_auto);
    assert!(info.subtitles[1].is_auto);
}

#[test]
fn test_progress_and_sanitization() {
    let prog = parse_ytdlp_line(
        "DLFORGE_PROGRESS: 64.2%| 4.2MiB/s|00:12|6420000|10000000|NA|downloading",
    )
    .unwrap();
    assert_eq!(prog.percent, 64.2);
    assert_eq!(prog.speed, "4.2MiB/s");

    assert_eq!(
        parse_ytdlp_output_line("DLFORGE_OUTPUT:/tmp/test.mp4").as_deref(),
        Some("/tmp/test.mp4")
    );

    let mut ff = FFmpegProgressParser::new(Some(100.0));
    assert!(ff.feed_line("out_time_us=25000000").is_none());
    assert!(ff.feed_line("speed=2.5x").is_none());
    let fprog = ff.feed_line("progress=continue").unwrap();
    assert!((fprog.percent - 25.0).abs() < 0.1);
    assert_eq!(fprog.eta, "00:30");

    let masked = sanitize_log_text("proxy http://user:pass123@127.0.0.1:8080 Cookie: sid=secret");
    assert!(!masked.contains("pass123"));
    assert!(!masked.contains("secret"));

    let (summary, _) = explain_error("HTTP Error 403: Forbidden", "zh_TW");
    assert!(summary.contains("403"));

    let cv = ConvertOptions {
        input_path: "/tmp/in.mov".to_string(),
        output_dir: "/tmp".to_string(),
        preset_id: "webm_vp9".to_string(),
        compression_mode: "target_size".to_string(),
        crf: 24,
        target_size_mb: 15.0,
        audio_bitrate: "128k".to_string(),
        overwrite: true,
    };
    let ff_cmd = build_ffmpeg_convert_command("ffmpeg", &cv, Some(60.0), Path::new("/tmp/out.webm"));
    assert_eq!(ff_cmd.iter().filter(|a| *a == "-b:v").count(), 1);
}
