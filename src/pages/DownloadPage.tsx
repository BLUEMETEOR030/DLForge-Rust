import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardPaste,
  Download,
  Film,
  FolderOpen,
  Layers,
  Link2,
  ListVideo,
  Loader2,
  Music,
  Sparkles,
  X,
} from "lucide-react";
import { api, formatDuration } from "../api";
import { SearchableSubtitleSelect } from "../components/SearchableSubtitleSelect";
import { tr } from "../i18n";
import {
  AppSettings,
  DownloadMode,
  MediaInfo,
  SubtitleTrack,
} from "../types";

interface Props {
  settings: AppSettings;
  toolsReady: boolean;
  onRequestSetupTools: () => void;
  onGoToQueue: () => void;
}

const STANDARD_TIERS: { height: number; label: string }[] = [
  { height: 2160, label: "4K (2160p)" },
  { height: 1440, label: "2K (1440p)" },
  { height: 1080, label: "1080p Full HD" },
  { height: 720, label: "720p HD" },
  { height: 480, label: "480p" },
  { height: 360, label: "360p" },
];

function formatHeightTier(height: number): string {
  const found = STANDARD_TIERS.find((t) => t.height === height);
  if (found) {
    if (height === 2160) return "4K";
    if (height === 1440) return "2K";
    return `${height}p`;
  }
  return `${height}p`;
}

export const DownloadPage: React.FC<Props> = ({
  settings,
  toolsReady,
  onRequestSetupTools,
  onGoToQueue,
}) => {
  const lang = settings.language;

  // Step 1: URL & Batch state
  const [url, setUrl] = useState("");
  const [isBatchMode, setIsBatchMode] = useState(false);
  const [batchText, setBatchText] = useState("");
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState("");
  const [mediaInfo, setMediaInfo] = useState<MediaInfo | null>(null);
  const lastInspectedRef = useRef("");

  // Step 2: Mode & Options state
  const [mode, setMode] = useState<DownloadMode>("video");
  const [videoQuality, setVideoQuality] = useState<string>("best");
  const [videoContainer, setVideoContainer] = useState<"mp4" | "mkv">("mp4");
  const [audioFormat, setAudioFormat] = useState<"mp3" | "m4a" | "flac">("mp3");
  const [audioQuality, setAudioQuality] = useState<"best" | "192K" | "128K">("best");
  const [selectedSubtitle, setSelectedSubtitle] = useState<SubtitleTrack | null>(null);
  const [embedSubtitles, setEmbedSubtitles] = useState<boolean>(true);
  const [downloadFullPlaylist, setDownloadFullPlaylist] = useState<boolean>(true);
  const [playlistItems, setPlaylistItems] = useState<string>("");
  const [outputDir, setOutputDir] = useState<string>(settings.defaultDownloadDir);
  const [queuedNoticeCount, setQueuedNoticeCount] = useState<number>(0);

  useEffect(() => {
    if (!outputDir && settings.defaultDownloadDir) {
      setOutputDir(settings.defaultDownloadDir);
    }
  }, [settings.defaultDownloadDir, outputDir]);

  const handleInspect = async (targetUrl?: string) => {
    const cleanUrl = (targetUrl ?? url).trim();
    if (!cleanUrl || isParsing) return;

    if (!toolsReady) {
      onRequestSetupTools();
      return;
    }

    lastInspectedRef.current = cleanUrl;
    setIsParsing(true);
    setParseError("");
    setQueuedNoticeCount(0);

    try {
      const info = await api.inspectMediaUrl(cleanUrl);
      setMediaInfo(info);
      setVideoQuality("best");
      setSelectedSubtitle(null);
      setDownloadFullPlaylist(info.isPlaylist);
      setPlaylistItems("");
    } catch (err) {
      setMediaInfo(null);
      setParseError(String(err));
    } finally {
      setIsParsing(false);
    }
  };

  // Auto-inspect when user pastes a full http(s) URL
  useEffect(() => {
    if (isBatchMode) return;
    const trimmed = url.trim();
    if (
      (trimmed.startsWith("http://") || trimmed.startsWith("https://")) &&
      trimmed.length > 12 &&
      trimmed !== lastInspectedRef.current
    ) {
      const timer = window.setTimeout(() => {
        handleInspect(trimmed);
      }, 550);
      return () => window.clearTimeout(timer);
    }
  }, [url, isBatchMode]);

  // Dynamically compute ONLY the video qualities actually supported by this video
  const videoQualityOptions = useMemo(() => {
    const isMultiVideo =
      isBatchMode || Boolean(mediaInfo?.isPlaylist && downloadFullPlaylist);

    if (isMultiVideo) {
      const prefix = tr(lang, "dl.quality_cap_prefix");
      return [
        { value: "best", label: tr(lang, "dl.quality_best_generic") },
        { value: "2160", label: `${prefix}4K (2160p)` },
        { value: "1080", label: `${prefix}1080p Full HD` },
        { value: "720", label: `${prefix}720p HD` },
        { value: "480", label: `${prefix}480p` },
      ];
    }

    const detected = mediaInfo?.availableHeights ?? [];
    if (detected.length === 0) {
      return [{ value: "best", label: tr(lang, "dl.quality_best_generic") }];
    }

    const maxH = mediaInfo?.maxHeight ?? detected[0];
    const bestLabel = tr(lang, "dl.quality_best_auto", {
      max: formatHeightTier(maxH),
    });

    const filteredTiers = STANDARD_TIERS.filter((tier) =>
      detected.includes(tier.height)
    ).map((tier) => ({
      value: String(tier.height),
      label: tier.label,
    }));

    return [{ value: "best", label: bestLabel }, ...filteredTiers];
  }, [mediaInfo, isBatchMode, downloadFullPlaylist, lang]);

  // Keep selected videoQuality valid whenever available options change
  useEffect(() => {
    if (!videoQualityOptions.some((o) => o.value === videoQuality)) {
      setVideoQuality("best");
    }
  }, [videoQualityOptions, videoQuality]);

  const batchUrls = useMemo(
    () =>
      batchText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.startsWith("http://") || l.startsWith("https://")),
    [batchText]
  );

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        setUrl(text.trim());
      }
    } catch {
      // Clipboard permission declined or unavailable
    }
  };

  const handlePickFolder = async () => {
    const picked = await api.pickFolder(outputDir || settings.defaultDownloadDir);
    if (picked) {
      setOutputDir(picked);
    }
  };

  const handleStartDownload = async () => {
    if (!toolsReady) {
      onRequestSetupTools();
      return;
    }

    const targets = isBatchMode
      ? batchUrls
      : url.trim()
      ? [url.trim()]
      : [];

    if (targets.length === 0) return;

    const targetDir = outputDir.trim() || settings.defaultDownloadDir;

    for (let i = 0; i < targets.length; i++) {
      const itemUrl = targets[i];
      const useSubtitle =
        mode === "video" && !isBatchMode && selectedSubtitle !== null;
      const isPl = Boolean(
        !isBatchMode && mediaInfo?.isPlaylist && downloadFullPlaylist
      );

      await api.enqueueDownload(
        {
          url: itemUrl,
          outputDir: targetDir,
          mode,
          videoQuality,
          videoContainer,
          audioFormat,
          audioQuality: audioFormat === "flac" ? "best" : audioQuality,
          subtitleLang: useSubtitle ? selectedSubtitle!.lang : "",
          subtitleIsAuto: useSubtitle ? selectedSubtitle!.isAuto : false,
          embedSubtitles: useSubtitle ? embedSubtitles : false,
          isPlaylist: isPl,
          playlistItems: isPl ? playlistItems.trim() : "",
        },
        !isBatchMode && mediaInfo ? mediaInfo.title : itemUrl
      );
    }

    setQueuedNoticeCount(targets.length);
  };

  const showStep2Card = isBatchMode || mediaInfo !== null;

  return (
    <div className="h-full overflow-y-auto px-8 py-7">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Page Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {tr(lang, "dl.title")}
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {tr(lang, "dl.subtitle")}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setIsBatchMode((prev) => !prev);
              setParseError("");
              setQueuedNoticeCount(0);
            }}
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-blue-500/50 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
          >
            <Layers className="w-3.5 h-3.5" />
            {isBatchMode ? tr(lang, "dl.single_mode") : tr(lang, "dl.batch_mode")}
          </button>
        </div>

        {/* Queued Success Toast Banner */}
        {queuedNoticeCount > 0 && (
          <div className="flex items-center justify-between gap-4 px-4 py-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 animate-slide-in">
            <div className="flex items-center gap-2.5 text-sm font-medium">
              <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
              <span>{tr(lang, "dl.queued_toast", { count: queuedNoticeCount })}</span>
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

        {/* STEP 1: Clean URL Input Card */}
        <div className="p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-sm">
          {!isBatchMode ? (
            <div className="flex items-center gap-2.5">
              <div className="relative flex-1 flex items-center">
                <Link2 className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                <input
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleInspect();
                  }}
                  placeholder={tr(lang, "dl.url_placeholder")}
                  className="w-full h-12 pl-10 pr-20 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all"
                />
                <div className="absolute right-2 flex items-center gap-1">
                  {url ? (
                    <button
                      type="button"
                      onClick={() => {
                        setUrl("");
                        setMediaInfo(null);
                        setParseError("");
                        lastInspectedRef.current = "";
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                      title="Clear"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handlePasteClipboard}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-200/70 dark:bg-slate-800 hover:bg-slate-300/70 dark:hover:bg-slate-700 transition-colors"
                    >
                      <ClipboardPaste className="w-3.5 h-3.5" />
                      {tr(lang, "dl.paste")}
                    </button>
                  )}
                </div>
              </div>

              <button
                type="button"
                disabled={!url.trim() || isParsing}
                onClick={() => handleInspect()}
                className="h-12 px-5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:pointer-events-none text-white text-sm font-semibold inline-flex items-center gap-2 shadow-sm shadow-blue-600/20 transition-all"
              >
                {isParsing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{tr(lang, "dl.parse")}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>{tr(lang, "dl.parse")}</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <textarea
                rows={4}
                value={batchText}
                onChange={(e) => setBatchText(e.target.value)}
                placeholder={tr(lang, "dl.batch_placeholder")}
                className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 resize-y"
              />
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {tr(lang, "dl.batch_count", { count: batchUrls.length })}
              </div>
            </div>
          )}

          {/* Parsing Status or Error */}
          {isParsing && (
            <div className="mt-3.5 flex items-center gap-2 text-xs text-blue-600 dark:text-blue-400 font-medium">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>{tr(lang, "dl.parsing")}</span>
            </div>
          )}

          {parseError && (
            <div className="mt-3.5 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300 leading-relaxed">
              {parseError}
            </div>
          )}

          {!showStep2Card && !isParsing && !parseError && (
            <p className="mt-3 text-xs text-slate-400 dark:text-slate-500 text-center">
              {tr(lang, "dl.step1_hint")}
            </p>
          )}
        </div>

        {/* STEP 2: Slide-out Media Preview & Consumer-Friendly Options */}
        {showStep2Card && (
          <div className="space-y-5 animate-slide-in">
            {/* Parsed Media Preview Card */}
            {!isBatchMode && mediaInfo && (
              <div className="p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-sm space-y-3.5">
                <div className="flex items-center gap-4">
                  {mediaInfo.thumbnailUrl ? (
                    <img
                      src={mediaInfo.thumbnailUrl}
                      alt={mediaInfo.title}
                      className="w-40 h-24 object-cover rounded-xl bg-slate-800 shrink-0 border border-slate-200/50 dark:border-slate-800"
                    />
                  ) : (
                    <div className="w-40 h-24 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                      <Film className="w-7 h-7 text-slate-400" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 line-clamp-2 leading-snug">
                      {mediaInfo.title}
                    </h2>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      {mediaInfo.uploader && (
                        <span className="truncate max-w-[220px]">
                          {mediaInfo.uploader}
                        </span>
                      )}
                      {mediaInfo.duration ? (
                        <>
                          <span>•</span>
                          <span>{formatDuration(mediaInfo.duration)}</span>
                        </>
                      ) : null}
                      {mediaInfo.maxHeight && (
                        <span className="px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-400 font-semibold">
                          {tr(lang, "dl.max_badge", {
                            max: formatHeightTier(mediaInfo.maxHeight),
                          })}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Playlist Banner */}
                {mediaInfo.isPlaylist && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 dark:text-blue-400">
                      <ListVideo className="w-4 h-4" />
                      <span>
                        {tr(lang, "dl.playlist_banner", {
                          count: mediaInfo.playlistCount,
                        })}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                        <button
                          type="button"
                          onClick={() => setDownloadFullPlaylist(true)}
                          className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                            downloadFullPlaylist
                              ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm"
                              : "text-slate-600 dark:text-slate-400"
                          }`}
                        >
                          {tr(lang, "dl.playlist_all")}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDownloadFullPlaylist(false)}
                          className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                            !downloadFullPlaylist
                              ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm"
                              : "text-slate-600 dark:text-slate-400"
                          }`}
                        >
                          {tr(lang, "dl.playlist_single")}
                        </button>
                      </div>

                      {downloadFullPlaylist && (
                        <input
                          type="text"
                          value={playlistItems}
                          onChange={(e) => setPlaylistItems(e.target.value)}
                          placeholder={tr(lang, "dl.playlist_range")}
                          className="h-8 w-44 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs focus:outline-none focus:border-blue-500"
                        />
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Main Options Card */}
            <div className="p-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-sm space-y-6">
              {/* 1. Primary Mode Choice: Video vs Audio */}
              <div className="space-y-2.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {tr(lang, "dl.choose_type")}
                </label>
                <div className="grid grid-cols-2 gap-3.5">
                  <button
                    type="button"
                    onClick={() => setMode("video")}
                    className={`flex items-center gap-3.5 p-4 rounded-2xl border-2 text-left transition-all ${
                      mode === "video"
                        ? "border-blue-600 bg-blue-600/5 dark:bg-blue-500/10"
                        : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                    }`}
                  >
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                        mode === "video"
                          ? "bg-blue-600 text-white shadow-md shadow-blue-600/25"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      <Film className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-slate-900 dark:text-white">
                        {tr(lang, "dl.mode_video")}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {tr(lang, "dl.mode_video_desc")}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMode("audio")}
                    className={`flex items-center gap-3.5 p-4 rounded-2xl border-2 text-left transition-all ${
                      mode === "audio"
                        ? "border-blue-600 bg-blue-600/5 dark:bg-blue-500/10"
                        : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                    }`}
                  >
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                        mode === "audio"
                          ? "bg-blue-600 text-white shadow-md shadow-blue-600/25"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      <Music className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-slate-900 dark:text-white">
                        {tr(lang, "dl.mode_audio")}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {tr(lang, "dl.mode_audio_desc")}
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              {/* 2. Mode-Specific Quality, Format & Subtitles */}
              <div className="space-y-4">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {tr(lang, "dl.choose_options")}
                </label>

                {mode === "video" ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Video Quality (Auto-filtered to only actual supported resolutions!) */}
                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                          {tr(lang, "dl.video_quality")}
                        </label>
                        <select
                          value={videoQuality}
                          onChange={(e) => setVideoQuality(e.target.value)}
                          className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                        >
                          {videoQualityOptions.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Video Format */}
                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                          {tr(lang, "dl.video_format")}
                        </label>
                        <select
                          value={videoContainer}
                          onChange={(e) =>
                            setVideoContainer(e.target.value as "mp4" | "mkv")
                          }
                          className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                        >
                          <option value="mp4">{tr(lang, "dl.format_mp4")}</option>
                          <option value="mkv">{tr(lang, "dl.format_mkv")}</option>
                        </select>
                      </div>
                    </div>

                    {/* Searchable Auto-Detected Subtitles (Single video mode) */}
                    {!isBatchMode && mediaInfo && !mediaInfo.isPlaylist && (
                      <div className="space-y-2.5">
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                          {tr(lang, "dl.subtitles")}
                        </label>
                        <SearchableSubtitleSelect
                          subtitles={mediaInfo.subtitles}
                          selected={selectedSubtitle}
                          onChange={setSelectedSubtitle}
                          lang={lang}
                        />

                        {selectedSubtitle && (
                          <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 animate-slide-in">
                            <button
                              type="button"
                              onClick={() => setEmbedSubtitles(true)}
                              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                                embedSubtitles
                                  ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm"
                                  : "text-slate-600 dark:text-slate-400"
                              }`}
                            >
                              {tr(lang, "dl.sub_embed")}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEmbedSubtitles(false)}
                              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                                !embedSubtitles
                                  ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm"
                                  : "text-slate-600 dark:text-slate-400"
                              }`}
                            >
                              {tr(lang, "dl.sub_srt")}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  /* AUDIO MODE: Format & Audio Quality (No video options, no subtitle clutter) */
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                        {tr(lang, "dl.audio_format")}
                      </label>
                      <select
                        value={audioFormat}
                        onChange={(e) =>
                          setAudioFormat(
                            e.target.value as "mp3" | "m4a" | "flac"
                          )
                        }
                        className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                      >
                        <option value="mp3">{tr(lang, "dl.aformat_mp3")}</option>
                        <option value="m4a">{tr(lang, "dl.aformat_m4a")}</option>
                        <option value="flac">{tr(lang, "dl.aformat_flac")}</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                        {tr(lang, "dl.audio_quality")}
                      </label>
                      {audioFormat === "flac" ? (
                        <div className="flex items-center h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-950/60 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                          {tr(lang, "dl.aquality_lossless")}
                        </div>
                      ) : (
                        <select
                          value={audioQuality}
                          onChange={(e) =>
                            setAudioQuality(
                              e.target.value as "best" | "192K" | "128K"
                            )
                          }
                          className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                        >
                          <option value="best">
                            {tr(lang, "dl.aquality_best")}
                          </option>
                          <option value="192K">
                            {tr(lang, "dl.aquality_std")}
                          </option>
                          <option value="128K">
                            {tr(lang, "dl.aquality_eco")}
                          </option>
                        </select>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Save Location & Primary Action */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                    {tr(lang, "dl.save_to")}
                  </div>
                  <div className="mt-0.5 flex items-center gap-2">
                    <FolderOpen className="w-4 h-4 text-slate-400 shrink-0" />
                    <span className="text-xs text-slate-700 dark:text-slate-300 truncate">
                      {outputDir || settings.defaultDownloadDir}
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
                  disabled={isBatchMode ? batchUrls.length === 0 : !url.trim()}
                  onClick={handleStartDownload}
                  className="h-12 px-7 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:pointer-events-none text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-md shadow-blue-600/25 transition-all shrink-0"
                >
                  <Download className="w-4 h-4" />
                  <span>
                    {isBatchMode
                      ? tr(lang, "dl.start_batch", { count: batchUrls.length })
                      : tr(lang, "dl.start_download")}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
