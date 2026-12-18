import React, { useEffect, useMemo, useState } from "react";
import {
  Clock,
  Download,
  FolderOpen,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { api } from "../api";
import { tr } from "../i18n";
import { HistoryRecord, Language } from "../types";

interface Props {
  lang: Language;
  refreshTick: number;
}

export const HistoryPage: React.FC<Props> = ({ lang, refreshTick }) => {
  const [records, setRecords] = useState<HistoryRecord[]>([]);
  const [query, setQuery] = useState("");

  const loadHistory = async () => {
    try {
      const list = await api.listHistory();
      setRecords(list);
    } catch {
      // Ignore outside Tauri runtime
    }
  };

  useEffect(() => {
    loadHistory();
  }, [refreshTick]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return records;
    return records.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.source.toLowerCase().includes(q) ||
        r.outputPath.toLowerCase().includes(q)
    );
  }, [records, query]);

  const handleClear = async () => {
    await api.clearHistory();
    setRecords([]);
  };

  return (
    <div className="h-full overflow-y-auto px-8 py-7">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {tr(lang, "h.title")}
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {tr(lang, "h.subtitle")}
            </p>
          </div>

          {records.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-red-600/10 text-red-600 dark:text-red-400 border border-red-500/20 hover:bg-red-600/20 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {tr(lang, "h.clear")}
            </button>
          )}
        </div>

        {records.length > 0 && (
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tr(lang, "h.search")}
              className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-blue-500"
            />
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="py-20 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center text-center px-6">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-900 flex items-center justify-center text-slate-400 mb-3">
              <Clock className="w-6 h-6" />
            </div>
            <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              {tr(lang, "h.empty")}
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filtered.map((rec) => (
              <div
                key={rec.id}
                className="p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                    {rec.taskType === "download" ? (
                      <Download className="w-4 h-4" />
                    ) : (
                      <RefreshCw className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {rec.title}
                    </div>
                    <div className="text-xs text-slate-400 truncate mt-0.5">
                      {rec.outputPath || rec.outputDir}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                      rec.status === "completed"
                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                        : rec.status === "failed"
                        ? "bg-red-500/15 text-red-600 dark:text-red-400"
                        : "bg-slate-500/15 text-slate-500"
                    }`}
                  >
                    {tr(lang, `task.status.${rec.status}`)}
                  </span>

                  <button
                    type="button"
                    onClick={() =>
                      api.openInFolder(rec.outputPath || rec.outputDir)
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    {tr(lang, "task.open_folder")}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
