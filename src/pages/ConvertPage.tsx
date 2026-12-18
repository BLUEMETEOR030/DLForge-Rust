import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  FileVideo,
  FolderOpen,
  Plus,
  RefreshCw,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { api } from "../api";
import { tr } from "../i18n";
import { BUILTIN_PRESETS, getPresetById } from "../presets";
import { AppSettings } from "../types";

interface Props {
  settings: AppSettings;
  toolsReady: boolean;
  onRequestSetupTools: () => void;
  onGoToQueue: () => void;
}

function baseFileName(fullPath: string): string {
  const parts = fullPath.split(/[/\\]/);
  return parts[parts.length - 1] || fullPath;
}

export const ConvertPage: React.FC<Props> = ({
  settings,
  toolsReady,
  onRequestSetupTools,
  onGoToQueue,
}) => {
  const lang = settings.language;

  const [files, setFiles] = useState<string[]>([]);
  const [presetId, setPresetId] = useState<string>("mp4_h264");
  const [compressionMode, setCompressionMode] = useState<
    "none" | "crf" | "target_size"
  >("none");
  const [crf, setCrf] = useState<number>(23);
  const [targetSizeMb, setTargetSizeMb] = useState<number>(25);
  const [audioBitrate, setAudioBitrate] = useState<string>("192k");
  const [outputDir, setOutputDir] = useState<string>(settings.defaultConvertDir);
  const [overwrite, setOverwrite] = useState<boolean>(false);
  const [queuedCount, setQueuedCount] = useState<number>(0);

  const currentPreset = getPresetById(presetId);

  useEffect(() => {
    if (!outputDir && settings.defaultConvertDir) {
      setOutputDir(settings.defaultConvertDir);
    }
  }, [settings.defaultConvertDir, outputDir]);

  // Listen for native Tauri drag-and-drop file events
  useEffect(() => {
    let unlisten: (() => void) | null = null;
    api
      .onFileDrop((droppedPaths) => {
        setFiles((prev) => {
          const merged = new Set([...prev, ...droppedPaths]);
          return Array.from(merged);
        });
        setQueuedCount(0);
      })
      .then((fn) => {
        unlisten = fn;
      });
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  const handlePresetChange = (nextId: string) => {
    setPresetId(nextId);
    const p = getPresetById(nextId);
    if (p.defaultCrf !== undefined) setCrf(p.defaultCrf);
    if (p.defaultAudioBitrate) setAudioBitrate(p.defaultAudioBitrate);
    if (!p.supportsCrf && !p.supportsTargetSize) {
      setCompressionMode("none");
    }
  };

  const handleBrowseFiles = async () => {
    const picked = await api.pickMediaFiles();
    if (picked.length > 0) {
      setFiles((prev) => Array.from(new Set([...prev, ...picked])));
      setQueuedCount(0);
    }
  };

  const handlePickFolder = async () => {
    const picked = await api.pickFolder(outputDir || settings.defaultConvertDir);
    if (picked) setOutputDir(picked);
  };

  const handleStartConvert = async () => {
    if (files.length === 0) return;
    if (!toolsReady) {
      onRequestSetupTools();
      return;
    }

    const targetDir = outputDir.trim() || settings.defaultConvertDir;
    const presetName =
      lang === "zh_TW" ? currentPreset.nameZh : currentPreset.nameEn;

    for (const filePath of files) {
      await api.enqueueConvert(
        {
          inputPath: filePath,
          outputDir: targetDir,
          presetId,
          compressionMode:
            currentPreset.supportsCrf || currentPreset.supportsTargetSize
              ? compressionMode
              : "none",
          crf,
          targetSizeMb,
          audioBitrate,
          overwrite,
        },
        `${baseFileName(filePath)} → ${presetName}`
      );
    }

    setQueuedCount(files.length);
  };

  const supportsCompression =
    currentPreset.supportsCrf || currentPreset.supportsTargetSize;
  const showAudioBitrate = Boolean(currentPreset.defaultAudioBitrate);

  return (
    <div className="h-full overflow-y-auto px-8 py-7">
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {tr(lang, "cv.title")}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {tr(lang, "cv.subtitle")}
          </p>
        </div>

        {queuedCount > 0 && (
          <div className="flex items-center justify-between gap-4 px-4 py-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 animate-slide-in">
            <div className="flex items-center gap-2.5 text-sm font-medium">
              <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
              <span>{tr(lang, "cv.queued_toast", { count: queuedCount })}</span>
            </div>
            <button
              type="button"
              onClick={onGoToQueue}
              className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
            >
              {tr(lang, "dl.view_queue")}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Drop Zone & Selected Files */}
        <div className="p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-sm space-y-4">
          <button
            type="button"
            onClick={handleBrowseFiles}
            className="w-full py-8 px-6 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 dark:hover:border-blue-500 bg-slate-50/70 dark:bg-slate-950/50 hover:bg-blue-500/5 transition-all flex flex-col items-center justify-center text-center gap-2"
          >
            <div className="w-11 h-11 rounded-2xl bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <UploadCloud className="w-5 h-5" />
            </div>
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              {tr(lang, "cv.drop_title")}
            </div>
            <div className="text-xs text-slate-400 dark:text-slate-500">
              {tr(lang, "cv.drop_desc")}
            </div>
          </button>

          {files.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {tr(lang, "cv.files_selected", { count: files.length })}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleBrowseFiles}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {tr(lang, "cv.add_more")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFiles([])}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {tr(lang, "cv.clear_all")}
                  </button>
                </div>
              </div>

              <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                {files.map((f) => (
                  <div
                    key={f}
                    className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileVideo className="w-4 h-4 text-blue-500 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                          {baseFileName(f)}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {f}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setFiles((prev) => prev.filter((item) => item !== f))
                      }
                      className="p-1 rounded-lg text-slate-400 hover:text-red-500 hover:bg-slate-200/60 dark:hover:bg-slate-800 shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Preset & Compression Card */}
        <div className="p-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-sm space-y-5">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              {tr(lang, "cv.preset")}
            </label>
            <select
              value={presetId}
              onChange={(e) => handlePresetChange(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
            >
              {BUILTIN_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {lang === "zh_TW" ? p.nameZh : p.nameEn}
                </option>
              ))}
            </select>
            <p className="text-xs text-slate-400 dark:text-slate-500 pt-0.5">
              {lang === "zh_TW" ? currentPreset.descZh : currentPreset.descEn}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {supportsCompression && (
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {tr(lang, "cv.compression")}
                </label>
                <select
                  value={compressionMode}
                  onChange={(e) =>
                    setCompressionMode(
                      e.target.value as "none" | "crf" | "target_size"
                    )
                  }
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                >
                  <option value="none">{tr(lang, "cv.comp_none")}</option>
                  {currentPreset.supportsCrf && (
                    <option value="crf">{tr(lang, "cv.comp_crf")}</option>
                  )}
                  {currentPreset.supportsTargetSize && (
                    <option value="target_size">
                      {tr(lang, "cv.comp_size")}
                    </option>
                  )}
                </select>
              </div>
            )}

            {showAudioBitrate && (
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {tr(lang, "cv.audio_bitrate")}
                </label>
                <select
                  value={audioBitrate}
                  onChange={(e) => setAudioBitrate(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                >
                  {["96k", "128k", "192k", "256k", "320k"].map((br) => (
                    <option key={br} value={br}>
                      {br}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {supportsCompression && compressionMode === "crf" && (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/70 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  CRF: <strong className="text-blue-600 dark:text-blue-400">{crf}</strong>
                </span>
                <span className="text-slate-400">{tr(lang, "cv.crf_hint")}</span>
              </div>
              <input
                type="range"
                min={14}
                max={40}
                value={crf}
                onChange={(e) => setCrf(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </div>
          )}

          {supportsCompression && compressionMode === "target_size" && (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/70 dark:border-slate-800 flex items-center gap-3">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-200">
                {tr(lang, "cv.target_mb")}
              </label>
              <input
                type="number"
                min={1}
                max={20000}
                step={1}
                value={targetSizeMb}
                onChange={(e) =>
                  setTargetSizeMb(Math.max(1, Number(e.target.value) || 25))
                }
                className="h-9 w-28 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:border-blue-500"
              />
            </div>
          )}

          <label className="inline-flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={overwrite}
              onChange={(e) => setOverwrite(e.target.checked)}
              className="w-4 h-4 rounded accent-blue-600"
            />
            <span>{tr(lang, "cv.overwrite")}</span>
          </label>

          {/* Footer Save Folder + Start Button */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                {tr(lang, "dl.save_to")}
              </div>
              <div className="mt-0.5 flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="text-xs text-slate-700 dark:text-slate-300 truncate">
                  {outputDir || settings.defaultConvertDir}
                </span>
                <button
                  type="button"
                  onClick={handlePickFolder}
                  className="shrink-0 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  {tr(lang, "dl.change_folder")}
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={files.length === 0}
              onClick={handleStartConvert}
              className="h-12 px-7 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:pointer-events-none text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-md shadow-blue-600/25 transition-all shrink-0"
            >
              <RefreshCw className="w-4 h-4" />
              <span>{tr(lang, "cv.start")}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
