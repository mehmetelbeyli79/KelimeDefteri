"use client";

import { ArrowLeft, Siren, Trash2 } from "lucide-react";
import { correctSentence, speechText } from "@/lib/grammar/engine";
import { GRAMMAR_RESCUE_STREAK, KIND_LABELS, TOPIC_BY_ID, type GrammarMistake } from "@/lib/grammar/types";
import { SpeakButtons } from "../SpeakButtons";
import { Button, Card, EmptyState, cx } from "../ui";

export function GrammarMistakeBook({
  mistakes,
  onStart,
  onRemove,
  onBack,
}: {
  mistakes: GrammarMistake[];
  onStart: () => void;
  onRemove: (key: string) => void;
  onBack: () => void;
}) {
  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" onClick={onBack}>
        <ArrowLeft className="h-5 w-5" /> Atölyeye dön
      </Button>

      {mistakes.length === 0 ? (
        <EmptyState
          icon="🎉"
          title="Gramer Hata Defterin bomboş!"
          text="Yanlış kurduğun cümleler buraya gelir. Bir yapıyı üst üste 2 kez doğru kurunca defterden silinir."
        />
      ) : (
        <>
          <Card className="bg-linear-to-br from-rose-50 to-amber-50 ring-rose-200">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-2xl font-extrabold text-rose-700">📕 Gramer Hata Defteri</h2>
                <p className="mt-1 text-slate-600">
                  <b>{mistakes.length}</b> cümle yapısı tekrar bekliyor. Her birini{" "}
                  <b>üst üste {GRAMMAR_RESCUE_STREAK} kez</b> doğru kur, defterden silinsin! 🎓
                </p>
              </div>
              <Button size="lg" variant="danger" onClick={onStart} className="shrink-0">
                <Siren className="h-5 w-5" /> Tekrar Çöz
              </Button>
            </div>
          </Card>

          <ul className="grid gap-3 md:grid-cols-2">
            {mistakes.map((m) => {
              const topic = TOPIC_BY_ID[m.topic];
              const progress = Math.min(m.consecutive_correct, GRAMMAR_RESCUE_STREAK);
              return (
                <li key={m.exercise_key} className="flex flex-col gap-3 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-rose-100">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                    <span className={cx("rounded-full px-3 py-1 ring-1", topic.tone)}>
                      {topic.emoji} {topic.short}
                    </span>
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-600">
                      {KIND_LABELS[m.kind].emoji} {KIND_LABELS[m.kind].label}
                    </span>
                    <span className="rounded-full bg-rose-100 px-3 py-1 text-rose-700">❌ {m.mistake_count}</span>
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-lg font-extrabold text-slate-800" lang="en">
                      {correctSentence(m.exercise)}
                    </p>
                    <SpeakButtons text={speechText(m.exercise)} size="sm" />
                  </div>
                  {m.last_answer && (
                    <p className="text-sm text-rose-600">
                      Son cevabın: <span className="line-through" lang="en">{m.last_answer}</span>
                    </p>
                  )}
                  <div className="mt-auto flex items-center justify-between">
                    <span
                      className="flex items-center gap-1 text-xs font-bold text-slate-500"
                      aria-label={`İlerleme ${progress}/${GRAMMAR_RESCUE_STREAK}`}
                    >
                      {Array.from({ length: GRAMMAR_RESCUE_STREAK }, (_, i) => (
                        <span key={i} className={cx("h-3.5 w-3.5 rounded-full", i < progress ? "bg-emerald-500" : "bg-rose-200")} />
                      ))}
                      <span className="ml-1">{GRAMMAR_RESCUE_STREAK - progress} doğru kaldı</span>
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-slate-400 hover:text-rose-600"
                      onClick={() => {
                        if (window.confirm("Bu cümle Gramer Hata Defteri'nden silinsin mi?")) onRemove(m.exercise_key);
                      }}
                      aria-label="Defterden sil"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
