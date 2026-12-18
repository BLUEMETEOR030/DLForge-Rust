pub fn explain_error(raw_output: &str, lang: &str) -> (String, String) {
    let lowered = raw_output.to_lowercase();
    let is_zh = lang == "zh_TW";

    let rules: &[(&[&str], (&str, &str), (&str, &str))] = &[
        (
            &[
                "http error 403",
                "403 forbidden",
                "sign in to confirm",
                "cookies",
                "login required",
            ],
            (
                "網站拒絕存取或要求登入驗證（403 / 需驗證）",
                "請先至「設定」更新 yt-dlp 至最新版本；若為私人或需登入會員影片，請確認影片是否為公開。",
            ),
            (
                "Access denied or login verification required (403).",
                "Update yt-dlp in Settings first, or verify that the video is publicly accessible.",
            ),
        ),
        (
            &[
                "video unavailable",
                "this video is private",
                "has been removed",
                "account associated with this video",
            ],
            (
                "影片不存在、已被刪除或設為私人影片",
                "請確認網址是否正確，並檢查該影片在瀏覽器中是否可正常觀看。",
            ),
            (
                "Video is unavailable, private, or has been removed.",
                "Verify the URL and check if the video plays normally in your browser.",
            ),
        ),
        (
            &["not available in your country", "geo-restricted", "geo restricted"],
            (
                "此影片受地區限制，目前所在地區無法存取",
                "可於「設定」中填入代理伺服器（Proxy）後再重試。",
            ),
            (
                "This video is geo-restricted in your region.",
                "Configure a proxy in Settings and retry.",
            ),
        ),
        (
            &["unsupported url", "no suitable extractor", "is not a valid url"],
            (
                "不支援的網址格式或無效連結",
                "請確認貼上的網址完整（包含 https://），並嘗試更新 yt-dlp。",
            ),
            (
                "Unsupported or invalid URL.",
                "Ensure the full URL (including https://) is pasted and try updating yt-dlp.",
            ),
        ),
        (
            &[
                "unable to download webpage",
                "timed out",
                "name resolution",
                "connection refused",
                "network is unreachable",
            ],
            (
                "網路連線失敗或逾時",
                "請檢查網路連線與代理伺服器設定，稍後點擊「重試」。",
            ),
            (
                "Network connection failed or timed out.",
                "Check your internet connection and proxy settings, then click Retry.",
            ),
        ),
        (
            &[
                "ffmpeg is not installed",
                "ffprobe and ffmpeg not found",
                "postprocessing: error",
            ],
            (
                "找不到 FFmpeg 或合併影音串流失敗",
                "請至「設定」頁面一鍵安裝 FFmpeg。",
            ),
            (
                "FFmpeg is missing or failed while merging streams.",
                "Open Settings to install FFmpeg with one click.",
            ),
        ),
        (
            &["already exists", "file exists"],
            (
                "目標輸出檔案已存在且未啟用覆寫",
                "請在轉檔選項勾選「覆寫已存在檔案」或更換輸出資料夾。",
            ),
            (
                "The destination file already exists.",
                "Enable overwrite in Convert options or choose a different output folder.",
            ),
        ),
        (
            &["no space left on device", "disk full"],
            (
                "磁碟空間不足",
                "請清理磁碟空間或更換輸出資料夾後重試。",
            ),
            (
                "Insufficient disk space.",
                "Free up disk space or choose another output folder.",
            ),
        ),
        (
            &["permission denied", "operation not permitted"],
            (
                "沒有權限寫入目標資料夾或執行外部工具",
                "請將輸出位置改為有寫入權限的資料夾（例如「下載」資料夾）。",
            ),
            (
                "Permission denied while writing output or running tool.",
                "Choose a writable folder such as your Downloads directory.",
            ),
        ),
        (
            &[
                "invalid data found when processing input",
                "moov atom not found",
                "could not find codec",
            ],
            (
                "來源媒體檔案損毀或編碼與該容器不相容",
                "請確認原始檔案可正常播放，或改用「MP4 (H.264)」進行重新編碼。",
            ),
            (
                "Input media appears corrupted or incompatible with the chosen container.",
                "Verify the source file plays properly, or re-encode using MP4 (H.264).",
            ),
        ),
    ];

    for (keywords, zh_pair, en_pair) in rules {
        if keywords.iter().any(|kw| lowered.contains(kw)) {
            let (s, g) = if is_zh { *zh_pair } else { *en_pair };
            return (s.to_string(), g.to_string());
        }
    }

    if is_zh {
        (
            "執行過程發生未預期的錯誤".to_string(),
            "請點擊「查看日誌」檢視詳細輸出，或至「設定」更新 yt-dlp 後重試。".to_string(),
        )
    } else {
        (
            "An unexpected error occurred during execution.".to_string(),
            "Click View Log for details, or update yt-dlp in Settings and retry.".to_string(),
        )
    }
}
