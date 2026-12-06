"use client";

import { useMemo, useState } from "react";
import { RESCUE_STREAK } from "@/lib/learning";
import type { VocabularyWord } from "@/lib/types";
import type { WordActions } from "./AppShell";
import { QuizRunner, buildQuestions, type Question } from "./Quiz";
import { SpeakButtons } from "./SpeakButtons";
import { Button, Card, EmptyState, cx } from "./ui";

/**
 * Hata Defteri: mistake_count > 0 olan kelimeler.
 * Kurtarma sınavında her kelime iki kez sorulur; üst üste 2 doğru → mistake_count = 0 (mezun).
 */
export function MistakeNotebook({ words, actions }: { words: VocabularyWord[]; actions: WordActions }) {
  const [questions, setQuestions] = useState<Question[] | null>(null);

  const mistakes = useMemo(
    () => words.filter((w) => w.mistake_count > 0).sort((a, b) => b.mistake_count - a.mistake_count),
    [words],
  );

  if (questions) {
    return (
      <QuizRunner
        title="📕 Kurtarma Sınavı"
        questions={questions}
        pool={words}
        actions={actions}
        rescue
        onExit={() => setQuestions(null)}
      />
    );
  }

  if (mistakes.length === 0) {
    return (
      <EmptyState
        icon="🎉"
        title="Hata Defterin bomboş!"
        text="Sınavlarda yanlış yaptığın kelimeler buraya gelir. Burada üst üste 2 kez doğru bilince mezun olurlar."
      />
    );
  }

  const start = () => setQuestions(buildQuestions(mistakes, words, "mixed", "mixed", RESCUE_STREAK));

  return (
    <div className="space-y-4">
      <Card className="bg-linear-to-br from-rose-50 to-amber-50 ring-rose-200">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-2xl font-extrabold text-rose-700">📕 Hata Defteri</h2>
            <p className="mt-1 text-slate-600">
              <b>{mistakes.length}</b> kelime kurtarılmayı bekliyor. Her kelimeyi <b>üst üste {RESCUE_STREAK} kez</b> doğru
              bil, defterden mezun olsun! 🎓
            </p>
          </div>
          <Button size="lg" variant="danger" onClick={start} className="shrink-0">
            🚑 Kurtarma Sınavını Başlat
          </Button>
        </div>
      </Card>

      <ul className="grid gap-3 sm:grid-cols-2">
        {mistakes.map((word) => {
          const progress = Math.min(word.consecutive_correct, RESCUE_STREAK);
          return (
            <li key={word.id} className="flex flex-col gap-2 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-rose-100">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="wrap-break-word text-xl font-extrabold text-slate-800" lang="en">
                    {word.english}
                  </p>
                  <p className="text-slate-600">{word.turkish}</p>
                </div>
                <SpeakButtons text={word.english} size="sm" />
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                <span className="rounded-full bg-rose-100 px-3 py-1 text-rose-700">❌ {word.mistake_count} hata</span>
                <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-700">📘 {word.unit}</span>
                <span className="ml-auto flex items-center gap-1" aria-label={`Mezuniyet ilerlemesi ${progress}/${RESCUE_STREAK}`}>
                  {Array.from({ length: RESCUE_STREAK }, (_, i) => (
                    <span
                      key={i}
                      className={cx("h-4 w-4 rounded-full", i < progress ? "bg-emerald-500" : "bg-slate-200")}
                    />
                  ))}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
