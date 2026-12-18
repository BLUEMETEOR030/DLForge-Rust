export type Language = "zh_TW" | "en_US";
export type ThemeMode = "dark" | "light";
export type PageKey = "download" | "convert" | "queue" | "history" | "settings";

export type TaskType = "download" | "convert";
export type TaskStatus =
  | "queued"
  | "running"
  | "paused"
  | "completed"
  | "failed"
  | "cancelled";

export type DownloadMode = "video" | "audio";

export interface DownloadOptions {
  url: string;
  outputDir: string;
  mode: DownloadMode;
  videoQuality: string; // "best" | "2160" | "1440" | "1080" | "720" | "480" | "360"
  videoContainer: "mp4" | "mkv";
  audioFormat: "mp3" | "m4a" | "flac";
  audioQuality: "best" | "192K" | "128K";
  subtitleLang: string; // "" when disabled
  subtitleIsAuto: boolean;
  embedSubtitles: boolean;
  isPlaylist: boolean;
  playlistItems: string;
}

export interface ConvertOptions {
  inputPath: string;
  outputDir: string;
  presetId: string;
  compressionMode: "none" | "crf" | "target_size";
  crf: number;
  targetSizeMb: number;
  audioBitrate: string;
  overwrite: boolean;
}

export interface SubtitleTrack {
  lang: string;
  name: string;
  isAuto: boolean;
}

export interface MediaInfo {
  url: string;
  title: string;
  duration: number | null;
  uploader: string;
  thumbnailUrl: string;
  isPlaylist: boolean;
  playlistCount: number;
  availableHeights: number[];
  maxHeight: number | null;
  subtitles: SubtitleTrack[];
}

export interface TaskProgress {
  percent: number;
  speed: string;
  eta: string;
  downloadedBytes: number | null;
  totalBytes: number | null;
  statusText: string;
}

export interface TaskItem {
  id: string;
  taskType: TaskType;
  title: string;
  source: string;
  outputDir: string;
  outputPath: string | null;
  status: TaskStatus;
  progress: TaskProgress;
  commandPreview: string;
  errorSummary: string;
  errorSuggestion: string;
  rawLog: string;
  createdAt: string;
  updatedAt: string;
  downloadOptions: DownloadOptions | null;
  convertOptions: ConvertOptions | null;
}

export interface HistoryRecord {
  id: string;
  taskType: TaskType;
  title: string;
  source: string;
  outputDir: string;
  outputPath: string;
  status: TaskStatus;
  errorSummary: string;
  commandPreview: string;
  createdAt: string;
  updatedAt: string;
}

export interface ToolStatus {
  name: string;
  path: string | null;
  version: string;
  source: "custom" | "managed" | "system" | "missing";
  available: boolean;
}

export interface InstallProgressEvent {
  tool: string;
  percent: number;
  message: string;
}

export interface AppSettings {
  language: Language;
  theme: ThemeMode;
  defaultDownloadDir: string;
  defaultConvertDir: string;
  maxConcurrentTasks: number;
  proxy: string;
  ytdlpPath: string;
  ffmpegPath: string;
  ffprobePath: string;
  filenameTemplate: string;
  embedMetadata: boolean;
  embedThumbnail: boolean;
}
