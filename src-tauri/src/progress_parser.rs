use crate::models::TaskProgress;
use regex::Regex;
use std::collections::HashMap;
use std::sync::OnceLock;

const YTDLP_PREFIX: &str = "DLFORGE_PROGRESS:";
const YTDLP_OUTPUT_PREFIX: &str = "DLFORGE_OUTPUT:";

fn clean_field(val: &str) -> String {
    let trimmed = val.trim();
    if matches!(trimmed, "" | "NA" | "N/A" | "Unknown" | "None") {
        String::new()
    } else {
        trimmed.to_string()
    }
}

fn parse_u64_opt(val: &str) -> Option<u64> {
    let c = clean_field(val);
    if c.is_empty() {
        return None;
    }
    c.parse::<f64>().ok().map(|v| v.max(0.0) as u64)
}

fn parse_percent(val: &str) -> f64 {
    let c = clean_field(val);
    let stripped = c.trim_end_matches('%').trim();
    stripped
        .parse::<f64>()
        .ok()
        .map(|v| v.clamp(0.0, 100.0))
        .unwrap_or(0.0)
}

fn std_ytdlp_re() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(r"\[download\]\s+(\d+(?:\.\d+)?)%\s+of\s+~?\s*\S+(?:\s+at\s+(\S+))?(?:\s+ETA\s+(\S+))?")
            .expect("valid regex")
    })
}

pub fn parse_ytdlp_line(line: &str) -> Option<TaskProgress> {
    let stripped = line.trim();
    if stripped.is_empty() {
        return None;
    }

    if let Some(payload) = stripped.strip_prefix(YTDLP_PREFIX) {
        let parts: Vec<&str> = payload.split('|').collect();
        if parts.len() >= 7 {
            let pct = parse_percent(parts[0]);
            let speed = clean_field(parts[1]);
            let eta = clean_field(parts[2]);
            let downloaded = parse_u64_opt(parts[3]);
            let total = parse_u64_opt(parts[4]).or_else(|| parse_u64_opt(parts[5]));
            let status = clean_field(parts[6]);
            let is_done = status == "finished";
            return Some(TaskProgress {
                percent: if is_done { 100.0 } else { pct },
                speed,
                eta: if is_done { "00:00".to_string() } else { eta },
                downloaded_bytes: downloaded,
                total_bytes: total,
                status_text: status,
            });
        }
    }

    if let Some(caps) = std_ytdlp_re().captures(stripped) {
        let pct = caps
            .get(1)
            .map(|m| parse_percent(m.as_str()))
            .unwrap_or(0.0);
        let speed = caps
            .get(2)
            .map(|m| clean_field(m.as_str()))
            .unwrap_or_default();
        let eta = caps
            .get(3)
            .map(|m| clean_field(m.as_str()))
            .unwrap_or_default();
        return Some(TaskProgress {
            percent: pct,
            speed,
            eta,
            downloaded_bytes: None,
            total_bytes: None,
            status_text: "downloading".to_string(),
        });
    }

    None
}

pub fn parse_ytdlp_output_line(line: &str) -> Option<String> {
    let stripped = line.trim();
    if let Some(path) = stripped.strip_prefix(YTDLP_OUTPUT_PREFIX) {
        let p = path.trim();
        if !p.is_empty() {
            return Some(p.to_string());
        }
    }
    if let Some(rest) = stripped.strip_prefix("[Merger] Merging formats into \"") {
        if let Some(p) = rest.strip_suffix('"') {
            return Some(p.to_string());
        }
    }
    if let Some(rest) = stripped.strip_prefix("[ExtractAudio] Destination: ") {
        let p = rest.trim();
        if !p.is_empty() {
            return Some(p.to_string());
        }
    }
    if let Some(rest) = stripped.strip_prefix("[download] ") {
        if let Some(p) = rest.strip_suffix(" has already been downloaded") {
            return Some(p.trim().to_string());
        }
    }
    None
}

pub fn format_seconds_hms(seconds: f64) -> String {
    let total = seconds.max(0.0).round() as u64;
    let hrs = total / 3600;
    let rem = total % 3600;
    let mins = rem / 60;
    let secs = rem % 60;
    if hrs > 0 {
        format!("{:02}:{:02}:{:02}", hrs, mins, secs)
    } else {
        format!("{:02}:{:02}", mins, secs)
    }
}

pub struct FFmpegProgressParser {
    duration_sec: Option<f64>,
    current: HashMap<String, String>,
}

impl FFmpegProgressParser {
    pub fn new(duration_sec: Option<f64>) -> Self {
        Self {
            duration_sec: duration_sec.filter(|d| *d > 0.0),
            current: HashMap::new(),
        }
    }

    pub fn feed_line(&mut self, line: &str) -> Option<TaskProgress> {
        let stripped = line.trim();
        let (k, v) = stripped.split_once('=')?;
        let key = k.trim().to_string();
        let val = v.trim().to_string();
        self.current.insert(key.clone(), val.clone());

        if key != "progress" {
            return None;
        }

        let is_end = val == "end";
        let out_sec = self.extract_out_seconds();
        let mut speed_str = self
            .current
            .get("speed")
            .cloned()
            .unwrap_or_default()
            .trim()
            .to_string();
        if matches!(speed_str.as_str(), "N/A" | "NA") {
            speed_str.clear();
        }

        let mut percent = if is_end { 100.0 } else { 0.0 };
        let mut eta = if is_end {
            "00:00".to_string()
        } else {
            String::new()
        };

        if !is_end {
            if let (Some(dur), Some(out)) = (self.duration_sec, out_sec) {
                percent = ((out / dur) * 100.0).clamp(0.0, 99.9);
                if let Some(mult) = speed_str
                    .trim_end_matches('x')
                    .trim()
                    .parse::<f64>()
                    .ok()
                    .filter(|m| *m > 0.0)
                {
                    let rem = (dur - out).max(0.0);
                    eta = format_seconds_hms(rem / mult);
                }
            }
        }

        self.current.clear();
        Some(TaskProgress {
            percent,
            speed: speed_str,
            eta,
            downloaded_bytes: None,
            total_bytes: None,
            status_text: if is_end {
                "finished".to_string()
            } else {
                "converting".to_string()
            },
        })
    }

    fn extract_out_seconds(&self) -> Option<f64> {
        for key in ["out_time_us", "out_time_ms"] {
            if let Some(raw) = self.current.get(key) {
                if !matches!(raw.as_str(), "N/A" | "NA") {
                    if let Ok(us) = raw.parse::<i64>() {
                        return Some((us.max(0) as f64) / 1_000_000.0);
                    }
                }
            }
        }
        if let Some(out_time) = self.current.get("out_time") {
            let parts: Vec<&str> = out_time.split(':').collect();
            if parts.len() == 3 {
                if let (Ok(h), Ok(m), Ok(s)) = (
                    parts[0].parse::<f64>(),
                    parts[1].parse::<f64>(),
                    parts[2].parse::<f64>(),
                ) {
                    return Some((h * 3600.0 + m * 60.0 + s).max(0.0));
                }
            }
        }
        None
    }
}
