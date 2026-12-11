"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { checkTypedAnswer, isDue, pickDistractors, shuffle } from "@/lib/learning";
import { speak } from "@/lib/speech";
import type { VocabularyWord } from "@/lib/types";
import type { WordActions } from "./AppShell";
import { LearningProgress } from "./LearningProgress";
import { SpeakButtons } from "./SpeakButtons";
import { Button, Card, EmptyState, SectionTitle, Segmented, cx, inputClass } from "./ui";

export type DirectionMode = "en-tr" | "tr-en" | "mixed";
export type TypeMode = "choice" | "typing" | "mixed";
type Direction = Exclude<DirectionMode, "mixed">;
type QuestionType = Exclude<TypeMode, "mixed">;

export interface Question {
  key: string;
  word: VocabularyWord;
  direction: Direction;
  type: QuestionType;
  options: string[];
}

const pick = <T,>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)];

export function buildQuestions(
  words: readonly VocabularyWord[],
  pool: readonly VocabularyWord[],
  directionMode: DirectionMode,
  typeMode: TypeMode,
  rounds = 1,
): Question[] {
  const questions: Question[] = [];
  for (let round = 0; round < rounds; round++) {
    for (const word of shuffle(words)) {
      const direction: Direction = directionMode === "mixed" ? pick<Direction>(["en-tr", "tr-en"]) : directionMode;
      let type: QuestionType = typeMode === "mixed" ? pick<QuestionType>(["choice", "typing"]) : typeMode;
      const field = direction === "en-tr" ? "turkish" : "english";
      let options: string[] = [];
      if (type === "choice") {
        const distractors = pickDistractors(word, pool, field, 3);
        if (distractors.length < 3) type = "typing";
        else options = shuffle([word[field], ...distractors]);
      }
      questions.push({ key: `${round}-${word.id}`, word, direction, type, options });
    }
  }
  return questions;
}

/* ------------------------------------------------------------------ */
/* Sınav ayarları                                                      */
/* ------------------------------------------------------------------ */

export function QuizSetup({ words, actions, onAdd }: { words: VocabularyWord[]; actions: WordActions; onAdd: () => void }) {
  const [direction, setDirection] = useState<DirectionMode>("mixed");
  const [type, setType] = useState<TypeMode>("mixed");
  const [unit, setUnit] = useState("");
  const [dueOnly, setDueOnly] = useState(false);
  const [count, setCount] = useState<"10" | "20" | "all">("10");
  const [questions, setQuestions] = useState<Question[] | null>(null);

  const units = useMemo(() => [...new Set(words.map((w) => w.unit))].sort(), [words]);
  const candidates = useMemo(() => {
    const now = Date.now();
    return words.filter((w) => (!unit || w.unit === unit) && (!dueOnly || isDue(w, now)));
  }, [words, unit, dueOnly]);

  if (words.length === 0) {
    return (
      <EmptyState icon="🎯" title="Sınav için kelime lazım" text="Önce birkaç kelime ekle, sonra kendini dene!">
        <Button onClick={onAdd}>📷 Kelime ekle</Button>
      </EmptyState>
    );
  }

  if (questions) {
    return (
      <QuizRunner
        title="Kelime Sınavı"
        questions={questions}
        pool={words}
        actions={actions}
        onExit={() => setQuestions(null)}
      />
    );
  }

  const start = () => {
    const limit = count === "all" ? candidates.length : Number(count);
    // Önce tekrar zamanı gelenler ve az bilinenler gelsin
    const now = Date.now();
    const ordered = shuffle(candidates).sort(
      (a, b) => Number(isDue(b, now)) - Number(isDue(a, now)) || a.consecutive_correct - b.consecutive_correct,
    );
    setQuestions(buildQuestions(ordered.slice(0, limit), words, direction, type));
  };

  return (
    <Card>
      <SectionTitle icon="🎯" title="Karışık Sınav" subtitle="Yönü ve soru tipini seç, sonra başla!" />
      <div className="space-y-5">
        <div>
          <p className="mb-2 text-sm font-bold text-slate-600">Yön</p>
          <Segmented<DirectionMode>
            value={direction}
            onChange={setDirection}
            options={[
              { value: "en-tr", label: "İng → Tr" },
              { value: "tr-en", label: "Tr → İng" },
              { value: "mixed", label: "🔀 Karışık" },
            ]}
          />
        </div>
        <div>
          <p className="mb-2 text-sm font-bold text-slate-600">Soru tipi</p>
          <Segmented<TypeMode>
            value={type}
            onChange={setType}
            options={[
              { value: "choice", label: "🔘 4 Şık" },
              { value: "typing", label: "⌨️ Yazarak" },
              { value: "mixed", label: "🔀 Karışık" },
            ]}
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <p className="mb-2 text-sm font-bold text-slate-600">Ünite</p>
            <select className={inputClass} value={unit} onChange={(e) => setUnit(e.target.value)}>
              <option value="">Tüm üniteler</option>
              {units.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
          <div>
            <p className="mb-2 text-sm font-bold text-slate-600">Soru sayısı</p>
            <Segmented<"10" | "20" | "all">
              value={count}
              onChange={setCount}
              options={[
                { value: "10", label: "10" },
                { value: "20", label: "20" },
                { value: "all", label: "Tümü" },
              ]}
            />
          </div>
        </div>
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-3 font-semibold text-slate-600">
          <input type="checkbox" checked={dueOnly} onChange={(e) => setDueOnly(e.target.checked)} className="h-6 w-6 accent-indigo-600" />
          Sadece tekrar zamanı gelen kelimeler
        </label>
        <Button size="lg" className="w-full" onClick={start} disabled={candidates.length === 0}>
          {candidates.length === 0 ? "Bu seçimde kelime yok" : `🚀 Sınavı Başlat (${Math.min(candidates.length, count === "all" ? Infinity : Number(count))} soru)`}
        </Button>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Sınav motoru                                                        */
/* ------------------------------------------------------------------ */

type Verdict = "correct" | "close" | "wrong";

interface Feedback {
  verdict: Verdict;
  given: string;
  expected: string;
  graduated: boolean;
  mastered: boolean;
  streak: number | null;
  /** Cevaptan sonra kelimenin güncel hali (ilerleme göstergesi için). */
  updated: VocabularyWord | null;
}

interface ResultEntry {
  word: VocabularyWord;
  correct: boolean;
}

export function QuizRunner({
  title,
  questions: initialQuestions,
  pool,
  actions,
  rescue = false,
  onExit,
}: {
  title: string;
  questions: Question[];
  pool: VocabularyWord[];
  actions: WordActions;
  rescue?: boolean;
  onExit: () => void;
}) {
  const [questions, setQuestions] = useState(initialQuestions);
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState("");
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [results, setResults] = useState<ResultEntry[]>([]);
  const [graduates, setGraduates] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);

  const question = questions[index];
  const finished = index >= questions.length;

  useEffect(() => {
    if (feedback) continueRef.current?.focus();
    else if (question?.type === "typing") inputRef.current?.focus();
  }, [feedback, question]);

  const answer = (given: string, verdict: Verdict, expected: string) => {
    if (!question || feedback) return;
    const correct = verdict !== "wrong";
    setFeedback({ verdict, given, expected, graduated: false, mastered: false, streak: null, updated: null });
    setResults((r) => [...r, { word: question.word, correct }]);
    speak(question.word.english);

    void actions.answerWord(question.word.id, { correct, rescue }).then((result) => {
      if (!result) return;
      setFeedback((f) =>
        f && f.given === given
          ? {
              ...f,
              graduated: result.graduated,
              mastered: result.mastered,
              streak: result.word.consecutive_correct,
              updated: result.word,
            }
          : f,
      );
      if (result.graduated) setGraduates((g) => (g.includes(result.word.english) ? g : [...g, result.word.english]));
    });
  };

  const chooseOption = (option: string) => {
    if (!question) return;
    const expected = question.direction === "en-tr" ? question.word.turkish : question.word.english;
    answer(option, option === expected ? "correct" : "wrong", expected);
  };

  const submitTyped = (event: FormEvent) => {
    event.preventDefault();
    if (!question || !typed.trim()) return;
    const toTurkish = question.direction === "en-tr";
    const expected = toTurkish ? question.word.turkish : question.word.english;
    const check = checkTypedAnswer(typed, expected, toTurkish ? "tr" : "en");
    answer(typed, check.result, check.result === "close" ? check.canonical : expected);
  };

  const next = () => {
    setFeedback(null);
    setTyped("");
    setIndex((i) => i + 1);
  };

  const retryWrong = () => {
    const wrongWords = [...new Map(results.filter((r) => !r.correct).map((r) => [r.word.id, r.word])).values()];
    const fresh = wrongWords.map((w) => pool.find((p) => p.id === w.id) ?? w);
    setQuestions(buildQuestions(fresh, pool, "mixed", "mixed"));
    setIndex(0);
    setResults([]);
    setFeedback(null);
    setTyped("");
  };

  if (finished) {
    const correctCount = results.filter((r) => r.correct).length;
    const wrong = [...new Map(results.filter((r) => !r.correct).map((r) => [r.word.id, r.word])).values()];
    const ratio = results.length > 0 ? correctCount / results.length : 0;
    return (
      <Card className="text-center">
        <p className="text-6xl" aria-hidden>
          {ratio === 1 ? "🏆" : ratio >= 0.7 ? "🎉" : ratio >= 0.4 ? "💪" : "🌱"}
        </p>
        <h2 className="mt-2 text-2xl font-extrabold text-slate-800">
          {ratio === 1 ? "Kusursuz!" : ratio >= 0.7 ? "Çok iyi gidiyorsun!" : "Devam et, gelişiyorsun!"}
        </h2>
        <p className="mt-2 text-lg text-slate-600">
          <b className="text-emerald-600">{correctCount}</b> doğru / <b>{results.length}</b> soru
        </p>

        {graduates.length > 0 && (
          <div className="mx-auto mt-4 max-w-md rounded-2xl bg-emerald-50 p-4 text-emerald-800 ring-1 ring-emerald-200">
            <p className="font-extrabold">🎓 Hata Defteri'nden mezun olanlar</p>
            <p className="mt-1">{graduates.join(", ")}</p>
          </div>
        )}

        {wrong.length > 0 && (
          <div className="mx-auto mt-4 max-w-md rounded-2xl bg-rose-50 p-4 text-left ring-1 ring-rose-200">
            <p className="mb-2 font-extrabold text-rose-700">Tekrar bakalım:</p>
            <ul className="space-y-1">
              {wrong.map((w) => (
                <li key={w.id} className="flex items-center justify-between gap-2">
                  <span>
                    <b lang="en">{w.english}</b> – {w.turkish}
                  </span>
                  <SpeakButtons text={w.english} size="sm" />
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mx-auto mt-6 grid max-w-md gap-3">
          {wrong.length > 0 && (
            <Button size="lg" variant="warning" onClick={retryWrong}>
              🔁 Yanlışları tekrar çöz
            </Button>
          )}
          <Button size="lg" onClick={onExit}>
            {rescue ? "📕 Hata Defteri'ne dön" : "🎯 Yeni sınav"}
          </Button>
        </div>
      </Card>
    );
  }

  const promptText = question.direction === "en-tr" ? question.word.english : question.word.turkish;
  const askText = question.direction === "en-tr" ? "Türkçesi nedir?" : "İngilizcesi nedir?";
  const progress = Math.round((index / questions.length) * 100);
  const correctOption = question.direction === "en-tr" ? question.word.turkish : question.word.english;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={onExit} aria-label="Sınavdan çık">
          ✕
        </Button>
        <div className="flex-1">
          <div className="mb-1 flex justify-between text-sm font-bold text-slate-500">
            <span>{title}</span>
            <span>
              {index + 1} / {questions.length}
            </span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-slate-200">
            <div
              className={cx("h-full rounded-full transition-all", rescue ? "bg-rose-500" : "bg-indigo-500")}
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </div>

      <Card className={cx("text-center", rescue && "ring-rose-200")}>
        <p className="text-sm font-bold uppercase tracking-wide text-slate-400">
          {askText}
        </p>
        <p
          className="my-4 wrap-break-word text-4xl font-extrabold text-slate-800 sm:text-5xl"
          lang={question.direction === "en-tr" ? "en" : "tr"}
        >
          {promptText}
        </p>
        {question.direction === "en-tr" && <SpeakButtons text={question.word.english} size="lg" className="mb-2" />}

        {question.type === "choice" ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {question.options.map((option) => {
              const isCorrect = option === correctOption;
              const isChosen = feedback?.given === option;
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => chooseOption(option)}
                  disabled={Boolean(feedback)}
                  lang={question.direction === "tr-en" ? "en" : "tr"}
                  className={cx(
                    "min-h-16 rounded-2xl px-4 py-3 text-lg font-bold ring-2 transition-colors",
                    !feedback && "bg-white text-slate-700 ring-slate-200 hover:bg-indigo-50 hover:ring-indigo-300 active:bg-indigo-100",
                    feedback && isCorrect && "bg-emerald-500 text-white ring-emerald-500",
                    feedback && isChosen && !isCorrect && "bg-rose-500 text-white ring-rose-500",
                    feedback && !isCorrect && !isChosen && "bg-white text-slate-400 ring-slate-100",
                  )}
                >
                  {option}
                </button>
              );
            })}
          </div>
        ) : (
          <form onSubmit={submitTyped} className="mx-auto mt-4 flex max-w-md flex-col gap-3">
            <input
              ref={inputRef}
              className={cx(inputClass, "min-h-14 text-center text-xl font-bold")}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              disabled={Boolean(feedback)}
              placeholder={question.direction === "en-tr" ? "Türkçesini yaz…" : "İngilizcesini yaz…"}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              lang={question.direction === "tr-en" ? "en" : "tr"}
              aria-label="Cevabın"
            />
            {!feedback && (
              <Button type="submit" size="lg" disabled={!typed.trim()}>
                Kontrol Et
              </Button>
            )}
          </form>
        )}

        {feedback && (
          <div
            className={cx(
              "animate-pop mt-5 rounded-2xl p-4 text-left",
              feedback.verdict === "correct" && "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200",
              feedback.verdict === "close" && "bg-amber-50 text-amber-800 ring-1 ring-amber-200",
              feedback.verdict === "wrong" && "bg-rose-50 text-rose-800 ring-1 ring-rose-200",
            )}
            role="status"
          >
            <p className="text-lg font-extrabold">
              {feedback.verdict === "correct" && "🎉 Harika, doğru!"}
              {feedback.verdict === "close" && (
                <>
                  👌 Çok yaklaştın! Doğru yazımı: <span className="underline">{feedback.expected}</span>
                </>
              )}
              {feedback.verdict === "wrong" && (
                <>
                  💡 Doğru cevap: <span className="underline">{feedback.expected}</span>
                </>
              )}
            </p>
            <p className="mt-1 text-sm">
              <b lang="en">{question.word.english}</b> = {question.word.turkish}
            </p>
            {question.word.example_sentence && (
              <p className="mt-1 text-sm italic" lang="en">
                “{question.word.example_sentence}”
              </p>
            )}
            {feedback.updated && !feedback.graduated && !feedback.mastered && (
              <div className="mt-3">
                <LearningProgress word={feedback.updated} />
              </div>
            )}
            {feedback.graduated && (
              <p className="mt-2 rounded-xl bg-emerald-600 px-3 py-2 font-extrabold text-white">
                🎓 Mezun oldu! Bu kelime Hata Defteri&apos;nden çıktı.
              </p>
            )}
            {feedback.mastered && (
              <p className="mt-2 rounded-xl bg-emerald-600 px-3 py-2 font-extrabold text-white">🏆 Bu kelimeyi öğrendin!</p>
            )}
          </div>
        )}

        {feedback && (
          <Button ref={continueRef} size="lg" className="mt-4 w-full" onClick={next}>
            {index + 1 < questions.length ? "Devam →" : "Sonuçları gör 🏁"}
          </Button>
        )}
      </Card>
    </div>
  );
}
