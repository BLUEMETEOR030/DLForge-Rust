import React, { useCallback, useEffect, useMemo, useState } from "react";
import { api, isTauriRuntime } from "./api";
import { DependencyModal } from "./components/DependencyModal";
import { Sidebar } from "./components/Sidebar";
import { ConvertPage } from "./pages/ConvertPage";
import { DownloadPage } from "./pages/DownloadPage";
import { HistoryPage } from "./pages/HistoryPage";
import { QueuePage } from "./pages/QueuePage";
import { SettingsPage } from "./pages/SettingsPage";
import { AppSettings, PageKey, TaskItem, ToolStatus } from "./types";

const DEFAULT_SETTINGS: AppSettings = {
  language: "zh_TW",
  theme: "dark",
  defaultDownloadDir: "",
  defaultConvertDir: "",
  maxConcurrentTasks: 3,
  proxy: "",
  ytdlpPath: "",
  ffmpegPath: "",
  ffprobePath: "",
  filenameTemplate: "%(title)s.%(ext)s",
  embedMetadata: true,
  embedThumbnail: false,
};

export const App: React.FC = () => {
  const [activePage, setActivePage] = useState<PageKey>("download");
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [tools, setTools] = useState<ToolStatus[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [depModalOpen, setDepModalOpen] = useState(false);
  const [historyRefreshTick, setHistoryRefreshTick] = useState(0);

  // Sync dark/light class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [settings.theme]);

  const refreshTools = useCallback(async (includeVersions = false) => {
    if (!isTauriRuntime()) return;
    const list = await api.checkTools(includeVersions);
    setTools(list);
  }, []);

  useEffect(() => {
    if (!isTauriRuntime()) return;

    let unlistenTasks: (() => void) | null = null;

    (async () => {
      const loadedSettings = await api.getSettings();
      setSettings(loadedSettings);

      const initialTasks = await api.listTasks();
      setTasks(initialTasks);

      const toolList = await api.checkTools(false);
      setTools(toolList);
      if (!toolList.every((t) => t.available)) {
        setDepModalOpen(true);
      }

      unlistenTasks = await api.onTasksChanged((updatedTasks) => {
        setTasks(updatedTasks);
        setHistoryRefreshTick((n) => n + 1);
      });
    })();

    return () => {
      if (unlistenTasks) unlistenTasks();
    };
  }, []);

  const handleSaveSettings = async (updated: AppSettings) => {
    setSettings(updated);
    if (isTauriRuntime()) {
      const persisted = await api.saveSettings(updated);
      setSettings(persisted);
      await refreshTools(false);
    }
  };

  const toolsReady = useMemo(
    () =>
      !isTauriRuntime() ||
      (tools.length >= 3 && tools.every((t) => t.available)),
    [tools]
  );

  const activeQueueCount = useMemo(
    () =>
      tasks.filter((t) => t.status === "queued" || t.status === "running")
        .length,
    [tasks]
  );

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Sidebar
        activePage={activePage}
        onSelectPage={setActivePage}
        activeQueueCount={activeQueueCount}
        toolsReady={toolsReady}
        onOpenToolSetup={() => setDepModalOpen(true)}
        lang={settings.language}
      />

      <main className="flex-1 h-full overflow-hidden">
        <div className={activePage === "download" ? "h-full" : "hidden"}>
          <DownloadPage
            settings={settings}
            toolsReady={toolsReady}
            onRequestSetupTools={() => setDepModalOpen(true)}
            onGoToQueue={() => setActivePage("queue")}
          />
        </div>

        <div className={activePage === "convert" ? "h-full" : "hidden"}>
          <ConvertPage
            settings={settings}
            toolsReady={toolsReady}
            onRequestSetupTools={() => setDepModalOpen(true)}
            onGoToQueue={() => setActivePage("queue")}
          />
        </div>

        <div className={activePage === "queue" ? "h-full" : "hidden"}>
          <QueuePage tasks={tasks} lang={settings.language} />
        </div>

        <div className={activePage === "history" ? "h-full" : "hidden"}>
          <HistoryPage
            lang={settings.language}
            refreshTick={historyRefreshTick}
          />
        </div>

        <div className={activePage === "settings" ? "h-full" : "hidden"}>
          <SettingsPage
            settings={settings}
            tools={tools}
            onSaveSettings={handleSaveSettings}
            onRefreshTools={refreshTools}
          />
        </div>
      </main>

      <DependencyModal
        open={depModalOpen}
        tools={tools}
        lang={settings.language}
        onClose={() => setDepModalOpen(false)}
        onInstalled={() => refreshTools(true)}
      />
    </div>
  );
};
