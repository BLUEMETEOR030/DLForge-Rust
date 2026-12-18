import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  History,
  ListTodo,
  RefreshCw,
  Settings,
} from "lucide-react";
import { tr } from "../i18n";
import { Language, PageKey } from "../types";

interface Props {
  activePage: PageKey;
  onSelectPage: (page: PageKey) => void;
  activeQueueCount: number;
  toolsReady: boolean;
  onOpenToolSetup: () => void;
  lang: Language;
}

export const Sidebar: React.FC<Props> = ({
  activePage,
  onSelectPage,
  activeQueueCount,
  toolsReady,
  onOpenToolSetup,
  lang,
}) => {
  const navItems: {
    key: PageKey;
    labelKey: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
  }[] = [
    { key: "download", labelKey: "nav.download", icon: Download },
    { key: "convert", labelKey: "nav.convert", icon: RefreshCw },
    {
      key: "queue",
      labelKey: "nav.queue",
      icon: ListTodo,
      badge: activeQueueCount,
    },
    { key: "history", labelKey: "nav.history", icon: History },
    { key: "settings", labelKey: "nav.settings", icon: Settings },
  ];

  return (
    <aside className="w-56 shrink-0 h-full flex flex-col justify-between border-r border-slate-200 dark:border-slate-800/90 bg-slate-100/80 dark:bg-slate-900/95 px-3.5 py-5 select-none">
      <div>
        {/* Brand Header */}
        <div className="px-3 mb-6">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center text-white font-bold text-sm shadow-sm shadow-blue-600/30">
              D
            </div>
            <div>
              <div className="text-lg font-bold tracking-tight text-slate-900 dark:text-white leading-none">
                DLForge
              </div>
              <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
                v0.2.0 • Tauri
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectPage(item.key)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  isActive
                    ? "bg-blue-600 text-white shadow-sm shadow-blue-600/25"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{tr(lang, item.labelKey)}</span>
                </div>
                {item.badge && item.badge > 0 ? (
                  <span
                    className={`px-2 py-0.5 text-[11px] font-semibold rounded-full ${
                      isActive
                        ? "bg-white/20 text-white"
                        : "bg-blue-600/15 text-blue-600 dark:text-blue-400"
                    }`}
                  >
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Engine Status Footer */}
      <button
        type="button"
        onClick={() => {
          if (!toolsReady) {
            onOpenToolSetup();
          } else {
            onSelectPage("settings");
          }
        }}
        className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium border text-left transition-colors ${
          toolsReady
            ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/15"
            : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20"
        }`}
      >
        {toolsReady ? (
          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
        ) : (
          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
        )}
        <span className="truncate">
          {toolsReady
            ? tr(lang, "status.tools_ok")
            : tr(lang, "status.tools_missing")}
        </span>
      </button>
    </aside>
  );
};
