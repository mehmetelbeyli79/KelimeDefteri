"use client";

import { ArrowRight, GraduationCap, Lightbulb, RotateCcw, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { correctSentence, speechText } from "@/lib/grammar/engine";
import { KIND_LABELS, TOPIC_BY_ID, type GrammarAttemptResult, type GrammarExercise } from "@/lib/grammar/types";
import { speak } from "@/lib/speech";
import { SpeakButtons } from "../SpeakButtons";
import { Button, Card, cx } from "../ui";
import { ExerciseView, type ExerciseOutcome } from "./ExerciseViews";
import { RuleCardButton } from "./RuleCardModal";

interface ResultEntry {
  exercise: GrammarExercise;
  correct: boolean;
}

/** Bir alıştırma setini sırayla çözdürür; geri bildirim ve sonuç ekranını yönetir. */
export function GrammarSession({
  title,
  exercises: initialExercises,
  rescue = false,
  onRecord,
  onExit,
}: {
  title: string;
  exercises: GrammarExercise[];
  /** Gramer Hata Defteri tekrarı mı? */
  rescue?: boolean;
  /** Cevabı Hata Defteri'ne işler; null dönerse kayıt yapılmadı. */
  onRecord: (exercise: GrammarExercise, outcome: ExerciseOutcome) => Promise<GrammarAttemptResult | null>;
  onExit: () => void;
}) {
  const [exercises, setExercises] = useState(initialExercises);
  const [round, setRound] = useState(0);
  const [index, setIndex] = useState(0);
  const [outcome, setOutcome] = useState<ExerciseOutcome | null>(null);
  const [removed, setRemoved] = useState(false);
  const [results, setResults] = useState<ResultEntry[]>([]);
  const [graduates, setGraduates] = useState<string[]>([]);
  const continueRef = useRef<HTMLButtonElement>(null);

  const exercise = exercises[index];
  const finished = index >= exercises.length;

  useEffect(() => {
    if (outcome) continueRef.current?.focus();
  }, [outcome]);

  const answer = (result: ExerciseOutcome) => {
    if (!exercise || outcome) return;
    setOutcome(result);
    setResults((r) => [...r, { exercise, correct: result.correct }]);
    if (result.correct) speak(speechText(exercise));

    const current = exercise;
    void onRecord(current, result).then((record) => {
      if (record?.removed) {
        setRemoved(true);
        setGraduates((g) => (g.includes(current.id) ? g : [...g, current.id]));
      }
    });
  };

  const next = () => {
    setOutcome(null);
    setRemoved(false);
    setIndex((i) => i + 1);
  };

  const retryWrong = () => {
    const wrong = [...new Map(results.filter((r) => !r.correct).map((r) => [r.exercise.id, r.exercise])).values()];
    setExercises(wrong);
    setRound((r) => r + 1);
    setIndex(0);
    setResults([]);
    setOutcome(null);
  };

  if (finished) {
    const correctCount = results.filter((r) => r.correct).length;
    const wrong = [...new Map(results.filter((r) => !r.correct).map((r) => [r.exercise.id, r.exercise])).values()];
    const ratio = results.length > 0 ? correctCount / results.length : 0;
    return (
      <Card className="text-center">
        <p className="text-6xl" aria-hidden>
          {ratio === 1 ? "🏆" : ratio >= 0.7 ? "🎉" : ratio >= 0.4 ? "💪" : "🌱"}
        </p>
        <h2 className="mt-2 text-2xl font-extrabold text-slate-800">
          {ratio === 1 ? "Kusursuz!" : ratio >= 0.7 ? "Harika gidiyorsun!" : "Her denemede gelişiyorsun!"}
        </h2>
        <p className="mt-2 text-lg text-slate-600">
          <b className="text-emerald-600">{correctCount}</b> doğru / <b>{results.length}</b> soru
        </p>

        {graduates.length > 0 && (
          <p className="mx-auto mt-4 flex max-w-md items-center justify-center gap-2 rounded-2xl bg-emerald-50 p-3 font-bold text-emerald-700 ring-1 ring-emerald-200">
            <GraduationCap className="h-6 w-6" /> {graduates.length} yapı Gramer Hata Defteri&apos;nden mezun oldu!
          </p>
        )}

        {wrong.length > 0 && (
          <div className="mx-auto mt-4 max-w-md space-y-2 rounded-2xl bg-rose-50 p-4 text-left ring-1 ring-rose-200">
            <p className="font-extrabold text-rose-700">Tekrar bakalım:</p>
            {wrong.map((e) => (
              <div key={e.id} className="flex items-start justify-between gap-2">
                <p className="font-semibold text-slate-700" lang="en">
                  {correctSentence(e)}
                </p>
                <SpeakButtons text={speechText(e)} size="sm" />
              </div>
            ))}
            <p className="pt-1 text-xs text-rose-600">Bunlar Gramer Hata Defteri&apos;ne eklendi.</p>
          </div>
        )}

        <div className="mx-auto mt-6 grid max-w-md gap-3">
          {wrong.length > 0 && (
            <Button size="lg" variant="warning" onClick={retryWrong}>
              <RotateCcw className="h-5 w-5" /> Yanlışları tekrar çöz
            </Button>
          )}
          <Button size="lg" onClick={onExit}>
            {rescue ? "📕 Gramer Hata Defteri'ne dön" : "🧩 Atölyeye dön"}
          </Button>
        </div>
      </Card>
    );
  }

  const topic = TOPIC_BY_ID[exercise.topic];
  const kind = KIND_LABELS[exercise.kind];
  const progress = Math.round((index / exercises.length) * 100);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={onExit} aria-label="Çık">
          <X className="h-5 w-5" />
        </Button>
        <div className="flex-1">
          <div className="mb-1 flex justify-between text-sm font-bold text-slate-500">
            <span className="truncate">{title}</span>
            <span>
              {index + 1} / {exercises.length}
            </span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-slate-200">
            <div
              className={cx("h-full rounded-full transition-all", rescue ? "bg-rose-500" : "bg-indigo-500")}
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
        <RuleCardButton topic={exercise.topic} size="sm" className="shrink-0" />
      </div>

      <Card className={cx(rescue && "ring-rose-200")}>
        <div className="mb-4 flex flex-wrap items-center justify-center gap-2 text-xs font-bold">
          <span className={cx("rounded-full px-3 py-1 ring-1", topic.tone)}>
            {topic.emoji} {topic.title}
          </span>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-600">
            {kind.emoji} {kind.label}
          </span>
        </div>

        <ExerciseView key={`${round}-${index}-${exercise.id}`} exercise={exercise} outcome={outcome} onAnswer={answer} />

        {outcome && (
          <div
            className={cx(
              "animate-pop mt-5 space-y-3 rounded-3xl p-4",
              outcome.correct ? "bg-emerald-50 ring-1 ring-emerald-200" : "bg-rose-50 ring-1 ring-rose-200",
            )}
            role="status"
          >
            <p className={cx("text-xl font-extrabold", outcome.correct ? "text-emerald-700" : "text-rose-700")}>
              {outcome.correct ? "🎉 Harika, doğru!" : "Neredeyse! Doğrusu şöyle:"}
            </p>

            <div className="flex items-start justify-between gap-2 rounded-2xl bg-white p-3 ring-1 ring-slate-200">
              <div>
                <p className="text-lg font-extrabold text-slate-800" lang="en">
                  {correctSentence(exercise)}
                </p>
                {exercise.tr && <p className="text-sm text-slate-500">{exercise.tr}</p>}
              </div>
              <SpeakButtons text={speechText(exercise)} size="sm" />
            </div>

            {!outcome.correct && outcome.given && (
              <p className="text-sm text-rose-700">
                Senin cevabın: <span className="font-bold line-through decoration-2" lang="en">{outcome.given}</span>
              </p>
            )}

            {!outcome.correct && (
              <div className="flex gap-3 rounded-2xl bg-amber-50 p-3 text-amber-900 ring-1 ring-amber-200">
                <Lightbulb className="mt-0.5 h-6 w-6 shrink-0 text-amber-500" />
                <p>
                  <b>İpucu:</b> {exercise.hint}
                </p>
              </div>
            )}

            {outcome.note && <p className="rounded-2xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">✏️ {outcome.note}</p>}

            {removed && (
              <p className="flex items-center gap-2 rounded-2xl bg-emerald-600 px-3 py-2 font-extrabold text-white">
                <GraduationCap className="h-5 w-5" /> Mezun oldu! Bu yapı Gramer Hata Defteri&apos;nden çıktı.
              </p>
            )}
          </div>
        )}

        {outcome && (
          <Button ref={continueRef} size="lg" className="mt-4 w-full" onClick={next}>
            {index + 1 < exercises.length ? "Devam" : "Sonuçları gör"} <ArrowRight className="h-5 w-5" />
          </Button>
        )}
      </Card>
    </div>
  );
}
