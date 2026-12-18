import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  DownloadCloud,
  FileDown,
  FolderOpen,
  Loader2,
  RefreshCw,
  Save,
} from "lucide-react";
import { api } from "../api";
import { tr } from "../i18n";
import { AppSettings, Language, ThemeMode, ToolStatus } from "../types";

interface Props {
  settings: AppSettings;
  tools: ToolStatus[];
  onSaveSettings: (updated: AppSettings) => Promise<void>;
  onRefreshTools: (includeVersions: boolean) => Promise<void>;
}

export const SettingsPage: React.FC<Props> = ({
  settings,
  tools,
  onSaveSettings,
  onRefreshTools,
}) => {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [savedNotice, setSavedNotice] = useState(false);
  const [installingTool, setInstallingTool] = useState<string | null>(null);
  const [installPct, setInstallPct] = useState(0);
  const [installMsg, setInstallMsg] = useState("");
  const [toolError, setToolError] = useState("");
  const [logs, setLogs] = useState<string[]>([]);

  const lang = draft.language;

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  useEffect(() => {
    onRefreshTools(true);
    loadLogs();

    let unlisten: (() => void) | null = null;
    api
      .onInstallProgress((ev) => {
        setInstallPct(Math.round(ev.percent));
        setInstallMsg(ev.message);
      })
      .then((fn) => {
        unlisten = fn;
      });
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  const loadLogs = async () => {
    try {
      const list = await api.getLogs();
      setLogs(list.slice(-250));
    } catch {
      // Ignore outside Tauri runtime
    }
  };

  const handleSave = async () => {
    await onSaveSettings(draft);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleInstantAppearance = async (
    nextLang: Language,
    nextTheme: ThemeMode
  ) => {
    const updated = { ...draft, language: nextLang, theme: nextTheme };
    setDraft(updated);
    await onSaveSettings(updated);
  };

  const handleInstallTool = async (target: "yt-dlp" | "ffmpeg") => {
    if (installingTool) return;
    setInstallingTool(target);
    setToolError("");
    setInstallPct(3);
    setInstallMsg(tr(lang, "dep.installing"));

    try {
      await api.installTool(target);
      await onRefreshTools(true);
      await loadLogs();
    } catch (err) {
      setToolError(String(err));
    } finally {
      setInstallingTool(null);
    }
  };

  const handleExportLogs = async () => {
    const dest = await api.pickSaveLogPath();
    if (dest) {
      await api.exportLogs(dest);
    }
  };

  const pickDirFor = async (field: "defaultDownloadDir" | "defaultConvertDir") => {
    const picked = await api.pickFolder(draft[field]);
    if (picked) {
      setDraft((prev) => ({ ...prev, [field]: picked }));
    }
  };

  return (
    <div className="h-full overflow-y-auto px-8 py-7">
      <div className="max-w-3xl mx-auto space-y-6 pb-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {tr(lang, "s.title")}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {tr(lang, "s.subtitle")}
          </p>
        </div>

        {/* 1. Appearance & Language */}
        <section className="p-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-sm space-y-4">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            {tr(lang, "s.appearance")}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                {tr(lang, "s.language")}
              </label>
              <select
                value={draft.language}
                onChange={(e) =>
                  handleInstantAppearance(
                    e.target.value as Language,
                    draft.theme
                  )
                }
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              >
                <option value="zh_TW">繁體中文</option>
                <option value="en_US">English</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                {tr(lang, "s.theme")}
              </label>
              <select
                value={draft.theme}
                onChange={(e) =>
                  handleInstantAppearance(
                    draft.language,
                    e.target.value as ThemeMode
                  )
                }
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              >
                <option value="dark">{tr(lang, "s.theme_dark")}</option>
                <option value="light">{tr(lang, "s.theme_light")}</option>
              </select>
            </div>
          </div>
        </section>

        {/* 2. Core Media Engines (Auto-managed) */}
        <section className="p-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {tr(lang, "s.tools")}
            </h2>
            <button
              type="button"
              onClick={() => onRefreshTools(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {tr(lang, "s.recheck")}
            </button>
          </div>

          <div className="space-y-3">
            {(
              [
                ["yt-dlp", "ytdlpPath"],
                ["ffmpeg", "ffmpegPath"],
                ["ffprobe", "ffprobePath"],
              ] as [string, "ytdlpPath" | "ffmpegPath" | "ffprobePath"][]
            ).map(([toolName, field]) => {
              const st = tools.find((t) => t.name === toolName);
              const ok = Boolean(st?.available);
              const sourceLabel =
                st?.source && st.source !== "missing"
                  ? tr(lang, `s.source_${st.source}`)
                  : "";
              return (
                <div
                  key={toolName}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/70 dark:border-slate-800 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                      {toolName}
                    </span>
                    {ok ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          {sourceLabel}
                          {st?.version ? ` • ${st.version.slice(0, 42)}` : ""}
                        </span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-medium">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>{tr(lang, "s.tool_missing")}</span>
                      </span>
                    )}
                  </div>

                  <input
                    type="text"
                    value={draft[field]}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, [field]: e.target.value }))
                    }
                    placeholder={tr(lang, "s.custom_placeholder")}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:border-blue-500"
                  />
                </div>
              );
            })}
          </div>

          {installingTool && (
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" />
                  {installMsg}
                </span>
                <span className="font-semibold">{installPct}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-blue-600 transition-all duration-200 rounded-full"
                  style={{ width: `${Math.max(4, Math.min(100, installPct))}%` }}
                />
              </div>
            </div>
          )}

          {toolError && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300">
              {toolError}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={Boolean(installingTool)}
              onClick={() => handleInstallTool("yt-dlp")}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white shadow-sm shadow-blue-600/20 transition-colors"
            >
              <DownloadCloud className="w-4 h-4" />
              {tr(lang, "s.install_ytdlp")}
            </button>

            <button
              type="button"
              disabled={Boolean(installingTool)}
              onClick={() => handleInstallTool("ffmpeg")}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors"
            >
              <DownloadCloud className="w-4 h-4" />
              {tr(lang, "s.install_ffmpeg")}
            </button>
          </div>
        </section>

        {/* 3. Folders & Rules */}
        <section className="p-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-sm space-y-4">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            {tr(lang, "s.paths_and_rules")}
          </h2>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              {tr(lang, "s.dl_dir")}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={draft.defaultDownloadDir}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    defaultDownloadDir: e.target.value,
                  }))
                }
                className="flex-1 h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-950 text-xs focus:outline-none focus:border-blue-500"
              />
              <button
                type="button"
                onClick={() => pickDirFor("defaultDownloadDir")}
                className="h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                {tr(lang, "dl.change_folder")}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              {tr(lang, "s.cv_dir")}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={draft.defaultConvertDir}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    defaultConvertDir: e.target.value,
                  }))
                }
                className="flex-1 h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-950 text-xs focus:outline-none focus:border-blue-500"
              />
              <button
                type="button"
                onClick={() => pickDirFor("defaultConvertDir")}
                className="h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                {tr(lang, "dl.change_folder")}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              {tr(lang, "s.filename_tpl")}
            </label>
            <input
              type="text"
              value={draft.filenameTemplate}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  filenameTemplate: e.target.value,
                }))
              }
              className="w-full h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-950 text-xs font-mono focus:outline-none focus:border-blue-500"
            />
            <p className="text-[11px] text-slate-400">
              {tr(lang, "s.filename_tpl_hint")}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                {tr(lang, "s.max_concurrent")}
              </label>
              <input
                type="number"
                min={1}
                max={16}
                value={draft.maxConcurrentTasks}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    maxConcurrentTasks: Math.max(
                      1,
                      Math.min(16, Number(e.target.value) || 3)
                    ),
                  }))
                }
                className="w-full h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                {tr(lang, "s.proxy")}
              </label>
              <input
                type="text"
                value={draft.proxy}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, proxy: e.target.value }))
                }
                placeholder="http://127.0.0.1:7890"
                className="w-full h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-950 text-xs focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.embedMetadata}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    embedMetadata: e.target.checked,
                  }))
                }
                className="w-4 h-4 rounded accent-blue-600"
              />
              <span>{tr(lang, "s.embed_metadata")}</span>
            </label>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.embedThumbnail}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    embedThumbnail: e.target.checked,
                  }))
                }
                className="w-4 h-4 rounded accent-blue-600"
              />
              <span>{tr(lang, "s.embed_thumbnail")}</span>
            </label>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              {savedNotice ? tr(lang, "s.saved") : ""}
            </span>
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-sm shadow-blue-600/20 transition-colors"
            >
              <Save className="w-4 h-4" />
              {tr(lang, "s.save")}
            </button>
          </div>
        </section>

        {/* 4. Diagnostic Logs */}
        <section className="p-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-sm space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {tr(lang, "s.logs")}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={loadLogs}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {tr(lang, "s.refresh_logs")}
              </button>
              <button
                type="button"
                onClick={handleExportLogs}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                <FileDown className="w-3.5 h-3.5" />
                {tr(lang, "s.export_logs")}
              </button>
            </div>
          </div>

          <pre className="h-44 p-3.5 rounded-xl bg-slate-950 text-slate-300 border border-slate-800 text-[11px] font-mono overflow-auto whitespace-pre-wrap">
            {logs.length > 0 ? logs.join("\n") : "(No logs recorded yet)"}
          </pre>
        </section>
      </div>
    </div>
  );
};
