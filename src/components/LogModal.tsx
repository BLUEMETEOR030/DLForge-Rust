import React from "react";
import { Terminal, X } from "lucide-react";
import { tr } from "../i18n";
import { Language, TaskItem } from "../types";

interface Props {
  task: TaskItem | null;
  lang: Language;
  onClose: () => void;
}

export const LogModal: React.FC<Props> = ({ task, lang, onClose }) => {
  if (!task) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl p-6 space-y-4 animate-slide-in">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Terminal className="w-5 h-5 text-blue-500 shrink-0" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
              {tr(lang, "task.log_title")} — {task.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {task.commandPreview && (
          <div className="space-y-1">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {tr(lang, "task.cmd_label")}
            </div>
            <pre className="p-3 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-700 dark:text-slate-300 overflow-x-auto whitespace-pre-wrap break-all">
              {task.commandPreview}
            </pre>
          </div>
        )}

        <pre className="h-72 p-3.5 rounded-xl bg-slate-950 text-slate-200 border border-slate-800 text-xs font-mono overflow-auto whitespace-pre-wrap">
          {task.rawLog || "(No output yet)"}
        </pre>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700"
          >
            {tr(lang, "common.close")}
          </button>
        </div>
      </div>
    </div>
  );
};
