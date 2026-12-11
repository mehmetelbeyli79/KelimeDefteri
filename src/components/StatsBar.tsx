"use client";

import { useMemo } from "react";
import { MASTERY_STREAK, isDue } from "@/lib/learning";
import type { VocabularyWord } from "@/lib/types";

export function StatsBar({
  words,
  onOpenMistakes,
  onStartQuiz,
  compact = false,
}: {
  words: VocabularyWord[];
  onOpenMistakes: () => void;
  onStartQuiz: () => void;
  /** Çalışma ekranlarında tek satırlık özet (içerik ekrana sığsın diye). */
  compact?: boolean;
}) {
  const stats = useMemo(() => {
    const now = Date.now();
    let mastered = 0;
    let mistakes = 0;
    let learning = 0;
    let fresh = 0;
    let due = 0;
    for (const w of words) {
      if (w.status === "mastered") mastered++;
      else if (w.status === "learning") learning++;
      else fresh++;
      if (w.mistake_count > 0) mistakes++;
      if (w.status !== "mastered" && isDue(w, now)) due++;
    }
    return { total: words.length, mastered, mistakes, learning, fresh, due };
  }, [words]);

  const percent = stats.total > 0 ? Math.round((stats.mastered / stats.total) * 100) : 0;

  if (compact) {
    return (
      <div className="mb-3 flex items-center gap-2 text-sm font-extrabold">
        <span className="flex min-h-10 flex-1 items-center justify-center gap-1 rounded-2xl bg-indigo-600 px-2 text-white">
          📚 {stats.total}
        </span>
        <span className="flex min-h-10 flex-1 items-center justify-center gap-1 rounded-2xl bg-emerald-500 px-2 text-white">
          🏆 {stats.mastered} <span className="text-xs text-emerald-100">%{percent}</span>
        </span>
        <button
          type="button"
          onClick={onOpenMistakes}
          className="flex min-h-10 flex-1 items-center justify-center gap-1 rounded-2xl bg-rose-500 px-2 text-white"
        >
          📕 {stats.mistakes}
        </button>
      </div>
    );
  }

  return (
    <div className="mb-4 space-y-2">
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <div className="rounded-3xl bg-indigo-600 p-3 text-white shadow-md shadow-indigo-200 sm:p-5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-indigo-100 sm:text-sm">📚 Toplam</p>
          <p className="mt-1 text-3xl font-extrabold sm:text-4xl">{stats.total}</p>
          <p className="text-[11px] text-indigo-100 sm:text-sm">kelime</p>
        </div>

        <div className="rounded-3xl bg-emerald-500 p-3 text-white shadow-md shadow-emerald-200 sm:p-5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-50 sm:text-sm">🏆 Öğrenilen</p>
          <p className="mt-1 text-3xl font-extrabold sm:text-4xl">
            {stats.mastered}
            <span className="ml-1 text-sm font-bold text-emerald-100 sm:text-base">%{percent}</span>
          </p>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/30" aria-hidden>
            <div className="h-full rounded-full bg-white transition-all" style={{ width: `${percent}%` }} />
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenMistakes}
          className="rounded-3xl bg-rose-500 p-3 text-left text-white shadow-md shadow-rose-200 transition-transform active:scale-[0.98] sm:p-5"
        >
          <p className="text-[11px] font-bold uppercase tracking-wide text-rose-50 sm:text-sm">📕 Hata Defteri</p>
          <p className="mt-1 text-3xl font-extrabold sm:text-4xl">{stats.mistakes}</p>
          <p className="text-[11px] text-rose-50 sm:text-sm">{stats.mistakes > 0 ? "kurtar →" : "tertemiz!"}</p>
        </button>
      </div>

      {stats.total > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white px-3 py-2 text-xs font-bold text-slate-600 ring-1 ring-slate-200/70 sm:text-sm">
          <span className="rounded-full bg-slate-100 px-2.5 py-1">🆕 Yeni {stats.fresh}</span>
          <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-indigo-700">🔥 Öğreniliyor {stats.learning}</span>
          <span className="hidden text-slate-400 lg:inline">
            · {MASTERY_STREAK} kez üst üste doğru bilinen kelime “öğrenildi” sayılır
          </span>
          {stats.due > 0 && (
            <button
              type="button"
              onClick={onStartQuiz}
              className="ml-auto min-h-9 rounded-full bg-amber-100 px-3 text-amber-800 transition-colors hover:bg-amber-200"
            >
              ⏰ Bugün çalışılacak {stats.due} kelime →
            </button>
          )}
        </div>
      )}
    </div>
  );
}
