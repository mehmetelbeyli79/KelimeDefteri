"use client";

import { Check, Hand, Keyboard } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { acceptedAnswers, checkBuilt, checkTyped, tokenize } from "@/lib/grammar/engine";
import type {
  AnswerMatchExercise,
  GapFillExercise,
  GrammarExercise,
  ScrambleExercise,
  TransformExercise,
} from "@/lib/grammar/types";
import { Button, Segmented, cx, inputClass } from "../ui";
import { WordBubbles } from "./WordBubbles";

export interface ExerciseOutcome {
  correct: boolean;
  /** Öğrencinin verdiği cevap (Hata Defteri'ne yazılır). */
  given: string;
  /** Puanı etkilemeyen küçük uyarı. */
  note?: string;
}

interface ViewProps<T extends GrammarExercise> {
  exercise: T;
  outcome: ExerciseOutcome | null;
  onAnswer: (outcome: ExerciseOutcome) => void;
}

/** Alıştırma türüne göre doğru görünümü seçer. */
export function ExerciseView(props: ViewProps<GrammarExercise>) {
  const { exercise } = props;
  switch (exercise.kind) {
    case "scramble":
      return <ScrambleView {...props} exercise={exercise} />;
    case "transform":
      return <TransformView {...props} exercise={exercise} />;
    case "gapfill":
      return <GapFillView {...props} exercise={exercise} />;
    case "answer-match":
      return <AnswerMatchView {...props} exercise={exercise} />;
  }
}

function Instruction({ children }: { children: ReactNode }) {
  return <p className="text-center text-sm font-bold uppercase tracking-wide text-slate-400">{children}</p>;
}

function resultOf(outcome: ExerciseOutcome | null): "correct" | "wrong" | null {
  return outcome ? (outcome.correct ? "correct" : "wrong") : null;
}

/* ------------------------------------------------------------------ */
/* 1. Kelime balonlarıyla cümle kurma                                  */
/* ------------------------------------------------------------------ */

function ScrambleView({ exercise, outcome, onAnswer }: ViewProps<ScrambleExercise>) {
  const isQuestion = exercise.answer.trim().endsWith("?");
  return (
    <div className="space-y-4">
      <Instruction>{isQuestion ? "Balonlarla soruyu kur" : "Balonlarla cümleyi kur"}</Instruction>
      {exercise.tr && (
        <p className="text-center text-xl font-extrabold text-slate-700">
          <span className="text-sm font-bold text-slate-400">Türkçesi: </span>
          {exercise.tr}
        </p>
      )}
      <WordBubbles
        answer={exercise.answer}
        extra={exercise.extra}
        locked={outcome !== null}
        result={resultOf(outcome)}
        onSubmit={(built, sentence) =>
          onAnswer({ correct: checkBuilt(built, acceptedAnswers(exercise)), given: sentence })
        }
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 2. Düz cümleyi soruya çevirme                                       */
/* ------------------------------------------------------------------ */

function Highlighted({ text, focus }: { text: string; focus?: string | null }) {
  if (!focus) return <>{text}</>;
  const start = text.toLowerCase().indexOf(focus.toLowerCase());
  if (start < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, start)}
      <mark className="rounded-lg bg-amber-200 px-1 text-slate-900 underline decoration-amber-500 decoration-4 underline-offset-4">
        {text.slice(start, start + focus.length)}
      </mark>
      {text.slice(start + focus.length)}
    </>
  );
}

function TransformView({ exercise, outcome, onAnswer }: ViewProps<TransformExercise>) {
  const [mode, setMode] = useState<"bubbles" | "keyboard">("bubbles");
  const [typed, setTyped] = useState("");
  const locked = outcome !== null;

  const submitTyped = (event: FormEvent) => {
    event.preventDefault();
    if (!typed.trim() || locked) return;
    const check = checkTyped(typed, acceptedAnswers(exercise));
    onAnswer({ correct: check.correct, given: typed.trim(), note: check.note });
  };

  return (
    <div className="space-y-4">
      <Instruction>
        {exercise.target === "yes-no" ? "Evet / Hayır sorusuna çevir" : "Sarı bilgiyi soran bir Wh- sorusu kur"}
      </Instruction>
      <p className="rounded-3xl bg-slate-50 px-4 py-5 text-center text-2xl font-extrabold leading-relaxed text-slate-800 sm:text-3xl" lang="en">
        <Highlighted text={exercise.statement} focus={exercise.target === "wh" ? exercise.focus : null} />
      </p>

      {!locked && (
        <Segmented<"bubbles" | "keyboard">
          value={mode}
          onChange={setMode}
          options={[
            { value: "bubbles", label: "🫧 Balonlarla" },
            { value: "keyboard", label: "⌨️ Yazarak" },
          ]}
        />
      )}

      {mode === "bubbles" ? (
        <WordBubbles
          answer={exercise.answer}
          extra={exercise.extra}
          locked={locked}
          result={resultOf(outcome)}
          onSubmit={(built, sentence) =>
            onAnswer({ correct: checkBuilt(built, acceptedAnswers(exercise)), given: sentence })
          }
        />
      ) : (
        <form onSubmit={submitTyped} className="space-y-3">
          <div className="relative">
            <Keyboard className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              className={cx(
                inputClass,
                "min-h-14 pl-12 text-lg font-bold",
                outcome?.correct === true && "bg-emerald-50 ring-emerald-400",
                outcome?.correct === false && "bg-rose-50 ring-rose-300",
              )}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              disabled={locked}
              placeholder={exercise.target === "yes-no" ? "ör. Is she ...?" : "ör. Where ...?"}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="sentences"
              spellCheck={false}
              lang="en"
              aria-label="Soru cümlen"
            />
          </div>
          {!locked && (
            <Button type="submit" size="lg" className="w-full" disabled={!typed.trim()}>
              <Check className="h-5 w-5" /> Kontrol Et
            </Button>
          )}
        </form>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 3. Akıllı boşluk doldurma                                           */
/* ------------------------------------------------------------------ */

function GapFillView({ exercise, outcome, onAnswer }: ViewProps<GapFillExercise>) {
  const [before, after] = exercise.sentence.split("___");
  const chosen = outcome?.given ?? null;

  return (
    <div className="space-y-5">
      <Instruction>Boşluğa hangisi gelir?</Instruction>
      <div className="rounded-3xl bg-slate-50 px-4 py-5 text-center" lang="en">
        <p className="text-2xl font-extrabold leading-relaxed text-slate-800 sm:text-3xl">
          {before}
          <span
            className={cx(
              "mx-1 inline-block min-w-20 rounded-xl border-b-4 px-2",
              !outcome && "border-dashed border-indigo-400 text-indigo-400",
              outcome?.correct && "border-emerald-500 bg-emerald-100 text-emerald-700",
              outcome && !outcome.correct && "border-rose-400 bg-rose-100 text-rose-700",
            )}
          >
            {chosen ?? " "}
          </span>
          {after}
        </p>
        {exercise.follow && <p className="mt-2 text-lg font-semibold italic text-slate-500">{exercise.follow}</p>}
      </div>

      <div className="grid grid-cols-2 gap-3">
        {exercise.options.map((option) => {
          const isAnswer = option === exercise.answer;
          const isChosen = option === chosen;
          return (
            <button
              key={option}
              type="button"
              disabled={outcome !== null}
              onClick={() => onAnswer({ correct: isAnswer, given: option })}
              lang="en"
              className={cx(
                "min-h-16 rounded-2xl px-3 text-xl font-extrabold ring-2 transition-colors",
                !outcome && "bg-white text-slate-700 ring-slate-200 hover:bg-indigo-50 hover:ring-indigo-300 active:bg-indigo-100",
                outcome && isAnswer && "bg-emerald-500 text-white ring-emerald-500",
                outcome && isChosen && !isAnswer && "bg-rose-500 text-white ring-rose-500",
                outcome && !isAnswer && !isChosen && "bg-white text-slate-300 ring-slate-100",
              )}
            >
              {option}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 4. Cevaba uygun soru bulma / kurma                                  */
/* ------------------------------------------------------------------ */

function AnswerMatchView({ exercise, outcome, onAnswer }: ViewProps<AnswerMatchExercise>) {
  const [mode, setMode] = useState<"choose" | "build">("choose");
  const locked = outcome !== null;

  // "Kendim kurayım" modunda yanlış seçeneklerden 2 çeldirici sözcük
  const answerWords = new Set(tokenize(exercise.answer).map((t) => t.toLowerCase()));
  const distractors = [
    ...new Set(
      exercise.options
        .filter((o) => o !== exercise.answer)
        .flatMap((o) => tokenize(o))
        .filter((t) => !answerWords.has(t.toLowerCase()) && /^[A-Za-z']+$/.test(t)),
    ),
  ].slice(0, 2);

  return (
    <div className="space-y-4">
      <Instruction>Bu cevaba uygun soru hangisi?</Instruction>

      <div className="flex items-end justify-center gap-2">
        <span className="text-3xl" aria-hidden>
          🧒
        </span>
        <p
          className="relative rounded-3xl rounded-bl-md bg-indigo-600 px-5 py-4 text-2xl font-extrabold text-white shadow-md shadow-indigo-200"
          lang="en"
        >
          {exercise.reply}
        </p>
      </div>

      {!locked && (
        <Segmented<"choose" | "build">
          value={mode}
          onChange={setMode}
          options={[
            { value: "choose", label: "👆 Seçerek" },
            { value: "build", label: "🫧 Kendim kurayım" },
          ]}
        />
      )}

      {mode === "build" ? (
        <WordBubbles
          answer={exercise.answer}
          extra={distractors}
          locked={locked}
          result={resultOf(outcome)}
          onSubmit={(built, sentence) => onAnswer({ correct: checkBuilt(built, [exercise.answer]), given: sentence })}
        />
      ) : (
        <div className="grid gap-3">
          {exercise.options.map((option) => {
            const isAnswer = option === exercise.answer;
            const isChosen = outcome?.given === option;
            return (
              <button
                key={option}
                type="button"
                disabled={locked}
                onClick={() => onAnswer({ correct: isAnswer, given: option })}
                lang="en"
                className={cx(
                  "flex min-h-14 items-center gap-3 rounded-2xl px-4 text-left text-lg font-bold ring-2 transition-colors",
                  !locked && "bg-white text-slate-700 ring-slate-200 hover:bg-indigo-50 hover:ring-indigo-300 active:bg-indigo-100",
                  locked && isAnswer && "bg-emerald-500 text-white ring-emerald-500",
                  locked && isChosen && !isAnswer && "bg-rose-500 text-white ring-rose-500",
                  locked && !isAnswer && !isChosen && "bg-white text-slate-300 ring-slate-100",
                )}
              >
                <Hand className="h-5 w-5 shrink-0 opacity-50" aria-hidden />
                {option}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
