export interface PresetItem {
  id: string;
  nameZh: string;
  nameEn: string;
  descZh: string;
  descEn: string;
  category: "video" | "audio" | "gif" | "remux";
  extension: string;
  defaultCrf?: number;
  defaultAudioBitrate?: string;
  supportsCrf: boolean;
  supportsTargetSize: boolean;
}

export const BUILTIN_PRESETS: PresetItem[] = [
  {
    id: "mp4_h264",
    nameZh: "MP4 (H.264 通用影片)",
    nameEn: "MP4 (H.264 Universal)",
    descZh: "相容性最高的影片格式，手機、電腦與社群平台皆可直接播放",
    descEn: "Most compatible video format across phones, PCs, and social platforms",
    category: "video",
    extension: "mp4",
    defaultCrf: 23,
    defaultAudioBitrate: "192k",
    supportsCrf: true,
    supportsTargetSize: true,
  },
  {
    id: "mp4_h265",
    nameZh: "MP4 (H.265 高壓縮影片)",
    nameEn: "MP4 (H.265 / HEVC)",
    descZh: "高效率編碼，同等畫質下檔案體積更小",
    descEn: "High-efficiency encoding producing smaller files at equivalent quality",
    category: "video",
    extension: "mp4",
    defaultCrf: 28,
    defaultAudioBitrate: "192k",
    supportsCrf: true,
    supportsTargetSize: true,
  },
  {
    id: "webm_vp9",
    nameZh: "WebM (VP9 網頁影片)",
    nameEn: "WebM (VP9 Web Video)",
    descZh: "適合網頁嵌入與串流播放的開源影音格式",
    descEn: "Open web video format ideal for web embedding and streaming",
    category: "video",
    extension: "webm",
    defaultCrf: 30,
    defaultAudioBitrate: "128k",
    supportsCrf: true,
    supportsTargetSize: true,
  },
  {
    id: "mp3",
    nameZh: "MP3 音樂（擷取／轉檔音訊）",
    nameEn: "MP3 Audio",
    descZh: "從影片擷取音軌或轉換為最通用的 MP3 格式",
    descEn: "Extract audio track or convert into universal MP3",
    category: "audio",
    extension: "mp3",
    defaultAudioBitrate: "320k",
    supportsCrf: false,
    supportsTargetSize: false,
  },
  {
    id: "aac",
    nameZh: "M4A / AAC 音訊",
    nameEn: "M4A / AAC Audio",
    descZh: "Apple 與行動裝置原生支援的高效率音訊格式",
    descEn: "Efficient audio format natively supported on Apple and mobile devices",
    category: "audio",
    extension: "m4a",
    defaultAudioBitrate: "256k",
    supportsCrf: false,
    supportsTargetSize: false,
  },
  {
    id: "flac",
    nameZh: "FLAC 無損音訊",
    nameEn: "FLAC Lossless Audio",
    descZh: "無損壓縮音訊，完整保留原始音質",
    descEn: "Lossless audio compression preserving original sound quality",
    category: "audio",
    extension: "flac",
    supportsCrf: false,
    supportsTargetSize: false,
  },
  {
    id: "gif",
    nameZh: "GIF 動態圖片",
    nameEn: "Animated GIF",
    descZh: "自動產生最佳調色盤的高畫質 GIF 動圖",
    descEn: "Convert video clip into an optimized-palette animated GIF",
    category: "gif",
    extension: "gif",
    supportsCrf: false,
    supportsTargetSize: false,
  },
  {
    id: "remux_mp4",
    nameZh: "極速無損換殼為 MP4（不重新編碼）",
    nameEn: "Fast Remux to MP4 (Lossless Copy)",
    descZh: "只更換容器為 MP4，幾秒完成、畫質零損耗",
    descEn: "Switch container to MP4 in seconds without re-encoding",
    category: "remux",
    extension: "mp4",
    supportsCrf: false,
    supportsTargetSize: false,
  },
  {
    id: "remux_mkv",
    nameZh: "極速無損換殼為 MKV（不重新編碼）",
    nameEn: "Fast Remux to MKV (Lossless Copy)",
    descZh: "只更換容器為 MKV，可容納幾乎所有視訊與音軌編碼",
    descEn: "Switch container to MKV in seconds supporting virtually all codecs",
    category: "remux",
    extension: "mkv",
    supportsCrf: false,
    supportsTargetSize: false,
  },
  {
    id: "extract_audio_copy",
    nameZh: "極速無損抽出原始音軌 (MKA)",
    nameEn: "Extract Original Audio Stream (Lossless)",
    descZh: "直接複製影片內建音軌，不經重新壓縮",
    descEn: "Copy original audio stream directly without re-compression",
    category: "remux",
    extension: "mka",
    supportsCrf: false,
    supportsTargetSize: false,
  },
];

export function getPresetById(id: string): PresetItem {
  return BUILTIN_PRESETS.find((p) => p.id === id) ?? BUILTIN_PRESETS[0];
}
