"use client";

import { useMemo } from "react";
import type { VocabularyWord } from "@/lib/types";

export function StatsBar({ words, onOpenMistakes }: { words: VocabularyWord[]; onOpenMistakes: () => void }) {
  const stats = useMemo(() => {
    const mastered = words.filter((w) => w.status === "mastered").length;
    const mistakes = words.filter((w) => w.mistake_count > 0).length;
    return { total: words.length, mastered, mistakes };
  }, [words]);

  const percent = stats.total > 0 ? Math.round((stats.mastered / stats.total) * 100) : 0;

  return (
    <div className="mb-3 grid grid-cols-3 gap-2 sm:gap-4">
      <div className="rounded-3xl bg-indigo-600 p-3 text-white shadow-md shadow-indigo-200 sm:p-5">
        <p className="text-xs font-bold uppercase tracking-wide text-indigo-100 sm:text-sm">📚 Toplam</p>
        <p className="mt-1 text-3xl font-extrabold sm:text-4xl">{stats.total}</p>
        <p className="text-xs text-indigo-100 sm:text-sm">kelime</p>
      </div>

      <div className="rounded-3xl bg-emerald-500 p-3 text-white shadow-md shadow-emerald-200 sm:p-5">
        <p className="text-xs font-bold uppercase tracking-wide text-emerald-50 sm:text-sm">🏆 Öğrenilen</p>
        <p className="mt-1 text-3xl font-extrabold sm:text-4xl">{stats.mastered}</p>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/30" aria-label={`%${percent} öğrenildi`}>
          <div className="h-full rounded-full bg-white transition-all" style={{ width: `${percent}%` }} />
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenMistakes}
        className="rounded-3xl bg-rose-500 p-3 text-left text-white shadow-md shadow-rose-200 transition-transform active:scale-[0.98] sm:p-5"
      >
        <p className="text-xs font-bold uppercase tracking-wide text-rose-50 sm:text-sm">📕 Hata Defteri</p>
        <p className="mt-1 text-3xl font-extrabold sm:text-4xl">{stats.mistakes}</p>
        <p className="text-xs text-rose-50 sm:text-sm">{stats.mistakes > 0 ? "kurtarmayı bekliyor" : "tertemiz!"}</p>
      </button>
    </div>
  );
}
