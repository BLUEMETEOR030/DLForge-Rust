import { invoke } from "@tauri-apps/api/core";
import { listen, UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open, save } from "@tauri-apps/plugin-dialog";
import {
  AppSettings,
  ConvertOptions,
  DownloadOptions,
  HistoryRecord,
  InstallProgressEvent,
  MediaInfo,
  TaskItem,
  ToolStatus,
} from "./types";

export const isTauriRuntime = (): boolean =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export const api = {
  getSettings: () => invoke<AppSettings>("get_settings"),
  saveSettings: (settings: AppSettings) =>
    invoke<AppSettings>("save_settings", { settings }),
  checkTools: (includeVersions = false) =>
    invoke<ToolStatus[]>("check_tools", { includeVersions }),
  installTool: (tool: "yt-dlp" | "ffmpeg" | "all") =>
    invoke<string>("install_tool", { tool }),
  cancelToolInstall: () => invoke<void>("cancel_tool_install"),
  inspectMediaUrl: (url: string) => invoke<MediaInfo>("inspect_media_url", { url }),
  listTasks: () => invoke<TaskItem[]>("list_tasks"),
  enqueueDownload: (options: DownloadOptions, title: string) =>
    invoke<TaskItem>("enqueue_download", { options, title }),
  enqueueConvert: (options: ConvertOptions, title: string) =>
    invoke<TaskItem>("enqueue_convert", { options, title }),
  pauseTask: (taskId: string) => invoke<boolean>("pause_task", { taskId }),
  resumeTask: (taskId: string) => invoke<boolean>("resume_task", { taskId }),
  cancelTask: (taskId: string) => invoke<boolean>("cancel_task", { taskId }),
  retryTask: (taskId: string) => invoke<boolean>("retry_task", { taskId }),
  removeTask: (taskId: string) => invoke<boolean>("remove_task", { taskId }),
  clearFinishedTasks: () => invoke<void>("clear_finished_tasks"),
  listHistory: () => invoke<HistoryRecord[]>("list_history"),
  clearHistory: () => invoke<void>("clear_history"),
  getLogs: () => invoke<string[]>("get_logs"),
  exportLogs: (destPath: string) => invoke<void>("export_logs", { destPath }),
  openInFolder: (path: string) => invoke<void>("open_in_folder", { path }),

  async pickFolder(defaultPath?: string): Promise<string | null> {
    if (!isTauriRuntime()) return null;
    const selected = await open({
      directory: true,
      multiple: false,
      defaultPath: defaultPath || undefined,
    });
    return typeof selected === "string" ? selected : null;
  },

  async pickMediaFiles(): Promise<string[]> {
    if (!isTauriRuntime()) return [];
    const selected = await open({
      directory: false,
      multiple: true,
      filters: [
        {
          name: "Media Files",
          extensions: [
            "mp4",
            "mkv",
            "webm",
            "mov",
            "avi",
            "flv",
            "ts",
            "m4v",
            "mp3",
            "m4a",
            "aac",
            "flac",
            "wav",
            "ogg",
            "opus",
          ],
        },
      ],
    });
    if (!selected) return [];
    return Array.isArray(selected) ? selected : [selected];
  },

  async pickSaveLogPath(): Promise<string | null> {
    if (!isTauriRuntime()) return null;
    const dest = await save({
      defaultPath: "dlforge-logs.txt",
      filters: [{ name: "Text File", extensions: ["txt", "log"] }],
    });
    return dest ?? null;
  },

  onTasksChanged(cb: (tasks: TaskItem[]) => void): Promise<UnlistenFn> {
    if (!isTauriRuntime()) return Promise.resolve(() => {});
    return listen<TaskItem[]>("tasks-changed", (e) => cb(e.payload));
  },

  onInstallProgress(cb: (ev: InstallProgressEvent) => void): Promise<UnlistenFn> {
    if (!isTauriRuntime()) return Promise.resolve(() => {});
    return listen<InstallProgressEvent>("tool-install-progress", (e) => cb(e.payload));
  },

  onFileDrop(cb: (paths: string[]) => void): Promise<UnlistenFn> {
    if (!isTauriRuntime()) return Promise.resolve(() => {});
    return getCurrentWebview().onDragDropEvent((event) => {
      if (event.payload.type === "drop" && event.payload.paths.length > 0) {
        cb(event.payload.paths);
      }
    });
  },
};

export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds || seconds <= 0) return "--:--";
  const total = Math.round(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}
