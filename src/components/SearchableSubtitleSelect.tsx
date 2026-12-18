import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, Subtitles, X } from "lucide-react";
import {
  buildSubtitleSearchKeywords,
  formatSubtitleDisplay,
  tr,
} from "../i18n";
import { Language, SubtitleTrack } from "../types";

interface Props {
  subtitles: SubtitleTrack[];
  selected: SubtitleTrack | null;
  onChange: (track: SubtitleTrack | null) => void;
  lang: Language;
}

export function subtitleTrackKey(track: SubtitleTrack): string {
  return `${track.isAuto ? "auto" : "official"}:${track.lang}`;
}

export const SearchableSubtitleSelect: React.FC<Props> = ({
  subtitles,
  selected,
  onChange,
  lang,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 20);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return subtitles;
    return subtitles.filter((item) =>
      buildSubtitleSearchKeywords(item).includes(q)
    );
  }, [subtitles, query]);

  if (subtitles.length === 0) {
    return (
      <div className="flex items-center gap-2.5 h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/50 text-slate-400 dark:text-slate-500 text-sm select-none">
        <Subtitles className="w-4 h-4 shrink-0" />
        <span className="truncate">{tr(lang, "dl.sub_no_available")}</span>
      </div>
    );
  }

  const selectedKey = selected ? subtitleTrackKey(selected) : "";

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between gap-2 h-11 px-3.5 rounded-xl border text-left text-sm transition-all ${
          open
            ? "border-blue-500 ring-2 ring-blue-500/20 bg-white dark:bg-slate-900"
            : "border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-600"
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Subtitles
            className={`w-4 h-4 shrink-0 ${
              selected ? "text-blue-500" : "text-slate-400"
            }`}
          />
          {selected ? (
            <>
              <span className="font-medium truncate text-slate-900 dark:text-slate-100">
                {formatSubtitleDisplay(selected, lang)}
              </span>
              <span
                className={`shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                  selected.isAuto
                    ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                    : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                }`}
              >
                {selected.isAuto
                  ? tr(lang, "dl.sub_auto")
                  : tr(lang, "dl.sub_official")}
              </span>
            </>
          ) : (
            <span className="text-slate-600 dark:text-slate-300 truncate">
              {tr(lang, "dl.sub_none")}
            </span>
          )}
        </div>
        <ChevronDown
          className={`w-4 h-4 shrink-0 text-slate-400 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div className="absolute z-40 left-0 right-0 mt-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden animate-slide-in">
          {/* Search Input Header */}
          <div className="p-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2 bg-slate-50/70 dark:bg-slate-950/60">
            <Search className="w-4 h-4 text-slate-400 shrink-0 ml-1" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tr(lang, "dl.sub_search_placeholder")}
              className="w-full bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="p-1 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-400"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Options List */}
          <div className="max-h-64 overflow-y-auto p-1.5 space-y-0.5">
            {!query.trim() && (
              <button
                type="button"
                onClick={() => {
                  onChange(null);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm transition-colors ${
                  selected === null
                    ? "bg-blue-600 text-white font-medium"
                    : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <span>{tr(lang, "dl.sub_none")}</span>
                {selected === null && <Check className="w-4 h-4 shrink-0" />}
              </button>
            )}

            {filtered.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                {tr(lang, "dl.sub_no_match")}
              </div>
            ) : (
              filtered.map((track) => {
                const key = subtitleTrackKey(track);
                const isSelected = key === selectedKey;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      onChange(track);
                      setOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-sm transition-colors ${
                      isSelected
                        ? "bg-blue-600 text-white font-medium"
                        : "text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    <span className="truncate text-left">
                      {formatSubtitleDisplay(track, lang)}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                          isSelected
                            ? "bg-white/20 text-white"
                            : track.isAuto
                            ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                            : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                        }`}
                      >
                        {track.isAuto
                          ? tr(lang, "dl.sub_auto")
                          : tr(lang, "dl.sub_official")}
                      </span>
                      {isSelected && <Check className="w-4 h-4" />}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
