import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Download,
  FileText,
  FolderOpen,
  Inbox,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Trash2,
  XCircle,
} from "lucide-react";
import { api } from "../api";
import { LogModal } from "../components/LogModal";
import { tr } from "../i18n";
import { Language, TaskItem, TaskStatus } from "../types";

interface Props {
  tasks: TaskItem[];
  lang: Language;
}

type FilterTab = "all" | "active" | "completed" | "failed";

const STATUS_BADGE_STYLES: Record<TaskStatus, string> = {
  queued: "bg-slate-500/15 text-slate-600 dark:text-slate-300",
  running: "bg-blue-600/15 text-blue-600 dark:text-blue-400",
  paused: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  completed: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  failed: "bg-red-500/15 text-red-600 dark:text-red-400",
  cancelled: "bg-slate-500/15 text-slate-500 dark:text-slate-400",
};

export const QueuePage: React.FC<Props> = ({ tasks, lang }) => {
  const [filter, setFilter] = useState<FilterTab>("all");
  const [logTask, setLogTask] = useState<TaskItem | null>(null);

  const filteredTasks = useMemo(() => {
    switch (filter) {
      case "active":
        return tasks.filter((t) =>
          ["queued", "running", "paused"].includes(t.status)
        );
      case "completed":
        return tasks.filter((t) => t.status === "completed");
      case "failed":
        return tasks.filter((t) =>
          ["failed", "cancelled"].includes(t.status)
        );
      default:
        return tasks;
    }
  }, [tasks, filter]);

  const hasFinished = tasks.some((t) =>
    ["completed", "failed", "cancelled"].includes(t.status)
  );

  return (
    <div className="h-full overflow-y-auto px-8 py-7">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {tr(lang, "q.title")}
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {tr(lang, "q.subtitle")}
            </p>
          </div>

          {hasFinished && (
            <button
              type="button"
              onClick={() => api.clearFinishedTasks()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {tr(lang, "q.clear_finished")}
            </button>
          )}
        </div>

        {/* Filter Tabs */}
        <div className="inline-flex p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          {(
            [
              ["all", "q.filter_all"],
              ["active", "q.filter_active"],
              ["completed", "q.filter_done"],
              ["failed", "q.filter_failed"],
            ] as [FilterTab, string][]
          ).map(([key, labelKey]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                filter === key
                  ? "bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              {tr(lang, labelKey)}
            </button>
          ))}
        </div>

        {/* Task List or Empty State */}
        {filteredTasks.length === 0 ? (
          <div className="py-20 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center text-center px-6">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-900 flex items-center justify-center text-slate-400 mb-3">
              <Inbox className="w-6 h-6" />
            </div>
            <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              {tr(lang, "q.empty")}
            </div>
            <div className="text-xs text-slate-400 dark:text-slate-500 mt-1">
              {tr(lang, "q.empty_hint")}
            </div>
          </div>
        ) : (
          <div className="space-y-3.5">
            {filteredTasks.map((task) => {
              const pct = Math.max(0, Math.min(100, task.progress.percent));
              const isDownload = task.taskType === "download";
              return (
                <div
                  key={task.id}
                  className="p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-sm space-y-3"
                >
                  {/* Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                        {isDownload ? (
                          <Download className="w-4 h-4" />
                        ) : (
                          <RefreshCw className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {task.title}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {task.outputPath || task.outputDir}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                        STATUS_BADGE_STYLES[task.status]
                      }`}
                    >
                      {tr(lang, `task.status.${task.status}`)}
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div className="space-y-1.5">
                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-200 ${
                          task.status === "completed"
                            ? "bg-emerald-500"
                            : task.status === "failed"
                            ? "bg-red-500"
                            : task.status === "paused"
                            ? "bg-amber-500"
                            : "bg-blue-600"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span>{pct.toFixed(1)}%</span>
                      <div className="flex items-center gap-3">
                        {task.progress.speed && <span>{task.progress.speed}</span>}
                        {task.progress.eta && <span>ETA {task.progress.eta}</span>}
                      </div>
                    </div>
                  </div>

                  {/* Plain-Language Error Box */}
                  {task.status === "failed" && task.errorSummary && (
                    <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
                      <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                      <div className="space-y-0.5 leading-relaxed">
                        <div className="font-semibold">{task.errorSummary}</div>
                        {task.errorSuggestion && (
                          <div className="text-red-600/90 dark:text-red-300/80">
                            {task.errorSuggestion}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Actions Row */}
                  <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {isDownload &&
                        (task.status === "queued" || task.status === "running") && (
                          <button
                            type="button"
                            onClick={() => api.pauseTask(task.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                          >
                            <Pause className="w-3.5 h-3.5" />
                            {tr(lang, "task.pause")}
                          </button>
                        )}

                      {isDownload && task.status === "paused" && (
                        <button
                          type="button"
                          onClick={() => api.resumeTask(task.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-blue-600 text-white hover:bg-blue-500"
                        >
                          <Play className="w-3.5 h-3.5" />
                          {tr(lang, "task.resume")}
                        </button>
                      )}

                      {(task.status === "queued" ||
                        task.status === "running" ||
                        task.status === "paused") && (
                        <button
                          type="button"
                          onClick={() => api.cancelTask(task.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          {tr(lang, "task.cancel")}
                        </button>
                      )}

                      {(task.status === "failed" || task.status === "cancelled") && (
                        <button
                          type="button"
                          onClick={() => api.retryTask(task.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-blue-600 text-white hover:bg-blue-500"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          {tr(lang, "task.retry")}
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          api.openInFolder(task.outputPath || task.outputDir)
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                        {tr(lang, "task.open_folder")}
                      </button>

                      <button
                        type="button"
                        onClick={() => setLogTask(task)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        {tr(lang, "task.view_log")}
                      </button>

                      {task.status !== "running" && (
                        <button
                          type="button"
                          onClick={() => api.removeTask(task.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-red-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          {tr(lang, "task.remove")}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <LogModal task={logTask} lang={lang} onClose={() => setLogTask(null)} />
    </div>
  );
};
