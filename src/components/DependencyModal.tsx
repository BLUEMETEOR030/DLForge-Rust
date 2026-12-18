import React, { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, DownloadCloud, Loader2, X } from "lucide-react";
import { api } from "../api";
import { tr } from "../i18n";
import { Language, ToolStatus } from "../types";

interface Props {
  open: boolean;
  tools: ToolStatus[];
  lang: Language;
  onClose: () => void;
  onInstalled: () => void;
}

export const DependencyModal: React.FC<Props> = ({
  open,
  tools,
  lang,
  onClose,
  onInstalled,
}) => {
  const [installing, setInstalling] = useState(false);
  const [percent, setPercent] = useState(0);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    let unlisten: (() => void) | null = null;
    api
      .onInstallProgress((ev) => {
        setPercent(Math.round(ev.percent));
        setMessage(ev.message);
      })
      .then((fn) => {
        unlisten = fn;
      });
    return () => {
      if (unlisten) unlisten();
    };
  }, [open]);

  if (!open) return null;

  const handleInstallAll = async () => {
    setInstalling(true);
    setError("");
    setPercent(2);
    setMessage(tr(lang, "dep.installing"));

    try {
      await api.installTool("all");
      setPercent(100);
      setMessage(tr(lang, "dep.done"));
      onInstalled();
      window.setTimeout(() => {
        setInstalling(false);
        onClose();
      }, 450);
    } catch (err) {
      setInstalling(false);
      setError(String(err));
    }
  };

  const handleCancelOrClose = async () => {
    if (installing) {
      await api.cancelToolInstall();
      setInstalling(false);
    } else {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl p-6 space-y-5 animate-slide-in">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <DownloadCloud className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {tr(lang, "dep.title")}
            </h2>
          </div>
          {!installing && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {tr(lang, "dep.desc")}
        </p>

        {/* Tool checklist */}
        <div className="space-y-2 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/70 dark:border-slate-800 p-3.5">
          {["yt-dlp", "ffmpeg", "ffprobe"].map((name) => {
            const st = tools.find((t) => t.name === name);
            const ok = Boolean(st?.available);
            return (
              <div
                key={name}
                className="flex items-center justify-between text-xs"
              >
                <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                  {name}
                </span>
                {ok ? (
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {tr(lang, "s.tool_ready")}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                    <AlertCircle className="w-3.5 h-3.5" />
                    {tr(lang, "s.tool_missing")}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {installing && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" />
                {message || tr(lang, "dep.installing")}
              </span>
              <span className="font-semibold">{percent}%</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-blue-600 transition-all duration-200 rounded-full"
                style={{ width: `${Math.max(3, Math.min(100, percent))}%` }}
              />
            </div>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleCancelOrClose}
            className="px-4 py-2.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {installing ? tr(lang, "dep.cancel_btn") : tr(lang, "dep.skip_btn")}
          </button>

          {!installing && (
            <button
              type="button"
              onClick={handleInstallAll}
              className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow-sm shadow-blue-600/25 transition-colors"
            >
              {tr(lang, "dep.install_btn")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
