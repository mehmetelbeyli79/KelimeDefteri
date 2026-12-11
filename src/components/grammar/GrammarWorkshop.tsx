"use client";

import { BookMarked, Play, Shuffle, Sparkles } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { GRADE5_GRAMMAR_BANK } from "@/data/grade5GrammarBank";
import { apiFetch, errorMessage } from "@/lib/apiClient";
import { buildRescueSession, buildSession, type KindChoice, type TopicChoice } from "@/lib/grammar/engine";
import { createGrammarRepository } from "@/lib/grammar/store";
import {
  EXERCISE_KINDS,
  GRAMMAR_TOPICS,
  KIND_LABELS,
  type GenerateGrammarResponse,
  type GrammarExercise,
  type GrammarMistake,
} from "@/lib/grammar/types";
import type { StorageMode, VocabularyWord } from "@/lib/types";
import { useToast } from "../Toast";
import { Button, Card, Spinner, cx } from "../ui";
import type { ExerciseOutcome } from "./ExerciseViews";
import { GrammarMistakeBook } from "./GrammarMistakeBook";
import { GrammarSession } from "./GrammarSession";
import { RuleCardButton } from "./RuleCardModal";

type View =
  | { name: "home" }
  | { name: "mistakes" }
  | { name: "session"; title: string; exercises: GrammarExercise[]; rescue: boolean };

const COUNTS = [5, 10, 15] as const;

export function GrammarWorkshop({ words, storage }: { words: VocabularyWord[]; storage: StorageMode }) {
  const notify = useToast();
  const repo = useMemo(() => createGrammarRepository(storage), [storage]);
  const [view, setView] = useState<View>({ name: "home" });
  const [topic, setTopic] = useState<TopicChoice>("mixed");
  const [kind, setKind] = useState<KindChoice>("all");
  const [count, setCount] = useState<number>(10);
  const [mistakes, setMistakes] = useState<GrammarMistake[]>([]);
  const [generating, setGenerating] = useState(false);

  const loadMistakes = useCallback(async () => {
    try {
      setMistakes(await repo.list());
    } catch (error) {
      notify("Gramer Hata Defteri yüklenemedi: " + errorMessage(error), "error");
    }
  }, [repo, notify]);

  useEffect(() => {
    void loadMistakes();
  }, [loadMistakes]);

  const mistakeKeys = useMemo(() => new Set(mistakes.map((m) => m.exercise_key)), [mistakes]);

  /** Yanlışlar her zaman, doğrular yalnızca defterdeki yapılar için kaydedilir (gereksiz istek olmasın). */
  const record = useCallback(
    async (exercise: GrammarExercise, outcome: ExerciseOutcome) => {
      if (outcome.correct && !mistakeKeys.has(exercise.id)) return null;
      try {
        const result = await repo.record(exercise, outcome.correct, outcome.given);
        setMistakes((list) => {
          const rest = list.filter((m) => m.exercise_key !== exercise.id);
          return result.mistake ? [result.mistake, ...rest] : rest;
        });
        return result;
      } catch (error) {
        notify("Gramer Hata Defteri'ne yazılamadı: " + errorMessage(error), "error");
        return null;
      }
    },
    [repo, mistakeKeys, notify],
  );

  const removeMistake = async (key: string) => {
    try {
      await repo.remove(key);
      setMistakes((list) => list.filter((m) => m.exercise_key !== key));
    } catch (error) {
      notify(errorMessage(error), "error");
    }
  };

  const available = useMemo(() => buildSession(GRADE5_GRAMMAR_BANK, topic, kind, 1000).length, [topic, kind]);

  const startBank = () => {
    const exercises = buildSession(GRADE5_GRAMMAR_BANK, topic, kind, count);
    if (exercises.length === 0) return;
    const title = topic === "mixed" ? "Karışık 5. Sınıf Tekrarı" : GRAMMAR_TOPICS.find((t) => t.id === topic)!.title;
    setView({ name: "session", title, exercises, rescue: false });
  };

  const startRescue = () => {
    if (mistakes.length === 0) return;
    setView({
      name: "session",
      title: "📕 Gramer Hata Defteri",
      exercises: buildRescueSession(mistakes.map((m) => m.exercise)),
      rescue: true,
    });
  };

  const generate = async () => {
    if (words.length === 0) {
      notify("Önce Kelime Havuzu'na birkaç kelime ekle.", "warning");
      return;
    }
    setGenerating(true);
    try {
      const result = await apiFetch<GenerateGrammarResponse>("/api/generate-grammar", {
        method: "POST",
        body: {
          topic,
          count: Math.min(count, 12),
          // Yerel modda sunucu kelimeleri veritabanından okuyamaz; istekle gönderilir.
          words:
            storage === "local"
              ? words.slice(0, 200).map((w) => ({ english: w.english, turkish: w.turkish, example_sentence: w.example_sentence }))
              : undefined,
        },
      });
      if (result.notice) notify(result.notice, "warning");
      setView({ name: "session", title: "✨ Kendi Kelimelerinle", exercises: result.exercises, rescue: false });
    } catch (error) {
      notify(errorMessage(error), "error");
    } finally {
      setGenerating(false);
    }
  };

  if (view.name === "session") {
    return (
      <GrammarSession
        key={view.title + view.exercises.map((e) => e.id).join()}
        title={view.title}
        exercises={view.exercises}
        rescue={view.rescue}
        onRecord={record}
        onExit={() => setView(view.rescue ? { name: "mistakes" } : { name: "home" })}
      />
    );
  }

  if (view.name === "mistakes") {
    return (
      <GrammarMistakeBook
        mistakes={mistakes}
        onStart={startRescue}
        onRemove={(key) => void removeMistake(key)}
        onBack={() => setView({ name: "home" })}
      />
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-extrabold text-slate-800 sm:text-2xl">
              🧩 Cümle & Soru Atölyesi
            </h2>
            <p className="mt-1 text-sm text-slate-500 sm:text-base">
              5. sınıf kalıplarıyla cümle ve soru kurmayı oyun gibi öğren.
            </p>
          </div>
          <RuleCardButton className="shrink-0" />
        </div>

        <p className="mb-2 mt-5 text-sm font-bold text-slate-600">1. Konu seç</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <TopicButton
            active={topic === "mixed"}
            onClick={() => setTopic("mixed")}
            emoji="🔀"
            title="Karışık 5. Sınıf Tekrarı"
            example="Tüm konulardan"
            tone="bg-slate-800 text-white ring-slate-800"
            className="col-span-2 sm:col-span-1"
          />
          {GRAMMAR_TOPICS.map((t) => (
            <TopicButton
              key={t.id}
              active={topic === t.id}
              onClick={() => setTopic(t.id)}
              emoji={t.emoji}
              title={t.title}
              example={t.example}
              tone={t.tone}
            />
          ))}
        </div>

        <p className="mb-2 mt-5 text-sm font-bold text-slate-600">2. Alıştırma türü</p>
        <div className="flex flex-wrap gap-2">
          {(["all", ...EXERCISE_KINDS] as KindChoice[]).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className={cx(
                "min-h-11 rounded-full px-4 text-sm font-bold transition-colors",
                kind === k ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200",
              )}
            >
              {k === "all" ? "🎲 Hepsi" : `${KIND_LABELS[k].emoji} ${KIND_LABELS[k].label}`}
            </button>
          ))}
        </div>

        <p className="mb-2 mt-5 text-sm font-bold text-slate-600">3. Soru sayısı</p>
        <div className="flex gap-2">
          {COUNTS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCount(c)}
              className={cx(
                "min-h-11 flex-1 rounded-2xl text-base font-extrabold transition-colors",
                count === c ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200",
              )}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <Button size="lg" onClick={startBank} disabled={available === 0}>
            <Play className="h-5 w-5" />
            {available === 0 ? "Bu seçimde soru yok" : `Başla (${Math.min(count, available)} soru)`}
          </Button>
          <Button size="lg" variant="success" onClick={generate} disabled={generating}>
            {generating ? <Spinner /> : <Sparkles className="h-5 w-5" />}
            {generating ? "Hazırlanıyor…" : "Kendi Kelimelerimle Alıştırma Üret"}
          </Button>
        </div>
        <p className="mt-2 text-center text-xs text-slate-400">
          <Shuffle className="mr-1 inline h-3 w-3" />
          Hazır bankada {GRADE5_GRAMMAR_BANK.length} alıştırma var · “Kendi Kelimelerim” Kelime Havuzu&apos;ndaki kelimelerinle
          yeni sorular üretir.
        </p>
      </Card>

      <button
        type="button"
        onClick={() => setView({ name: "mistakes" })}
        className="flex w-full items-center gap-4 rounded-3xl bg-rose-500 p-4 text-left text-white shadow-md shadow-rose-200 transition-transform active:scale-[0.99] sm:p-5"
      >
        <BookMarked className="h-10 w-10 shrink-0" />
        <span className="flex-1">
          <span className="block text-lg font-extrabold">Gramer Hata Defteri</span>
          <span className="block text-sm text-rose-50">
            {mistakes.length > 0
              ? `${mistakes.length} cümle yapısı tekrar bekliyor`
              : "Yanlış kurduğun cümleler burada toplanır"}
          </span>
        </span>
        <span className="rounded-full bg-white/25 px-3 py-1 text-xl font-extrabold">{mistakes.length}</span>
      </button>
    </div>
  );
}

function TopicButton({
  active,
  onClick,
  emoji,
  title,
  example,
  tone,
  className,
}: {
  active: boolean;
  onClick: () => void;
  emoji: string;
  title: string;
  example: string;
  tone: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cx(
        "flex min-h-20 flex-col items-start justify-center gap-0.5 rounded-2xl px-3 py-2 text-left ring-2 transition-all",
        tone,
        active ? "scale-[1.02] shadow-md outline-solid outline-4 outline-offset-2 outline-indigo-500" : "opacity-80 hover:opacity-100",
        className,
      )}
    >
      <span className="text-sm font-extrabold sm:text-base">
        {emoji} {title}
      </span>
      <span className="text-xs opacity-80" lang="en">
        {example}
      </span>
    </button>
  );
}
