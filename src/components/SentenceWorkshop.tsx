"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { apiFetch, errorMessage } from "@/lib/apiClient";
import { checkTypedAnswer, maskWordInSentence, shuffle, type MaskedSentence } from "@/lib/learning";
import { speak } from "@/lib/speech";
import type { SentenceFeedback, VocabularyWord } from "@/lib/types";
import type { WordActions } from "./AppShell";
import { SpeakButtons } from "./SpeakButtons";
import { useToast } from "./Toast";
import { Button, Card, EmptyState, SectionTitle, Segmented, Spinner, cx, inputClass } from "./ui";

type Mode = "blank" | "own";

export function SentenceWorkshop({
  words,
  actions,
  onAdd,
}: {
  words: VocabularyWord[];
  actions: WordActions;
  onAdd: () => void;
}) {
  const [mode, setMode] = useState<Mode>("blank");

  if (words.length === 0) {
    return (
      <EmptyState icon="✍️" title="Cümle atölyesi için kelime lazım" text="Önce birkaç kelime ekle.">
        <Button onClick={onAdd}>📷 Kelime ekle</Button>
      </EmptyState>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <SectionTitle icon="✍️" title="Cümle İçi Kullanım Atölyesi" subtitle="Kelimeleri cümle içinde kullanmayı öğren." />
        <Segmented<Mode>
          value={mode}
          onChange={setMode}
          options={[
            { value: "blank", label: "🧩 Boşluk Doldurma" },
            { value: "own", label: "💬 Kendi Cümleni Kur" },
          ]}
        />
      </Card>
      {mode === "blank" ? <FillInTheBlank words={words} actions={actions} /> : <OwnSentence words={words} />}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Boşluk doldurma                                                     */
/* ------------------------------------------------------------------ */

interface BlankItem {
  word: VocabularyWord;
  masked: MaskedSentence;
}

function FillInTheBlank({ words, actions }: { words: VocabularyWord[]; actions: WordActions }) {
  const items = useMemo<BlankItem[]>(
    () =>
      words.flatMap((word) => {
        const masked = word.example_sentence ? maskWordInSentence(word.example_sentence, word.english) : null;
        return masked ? [{ word, masked }] : [];
      }),
    [words],
  );
  const [order, setOrder] = useState<string[]>(() => shuffle(items.map((i) => i.word.id)));
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState("");
  const [hint, setHint] = useState(false);
  const [result, setResult] = useState<{ verdict: "correct" | "close" | "wrong"; expected: string } | null>(null);
  const [score, setScore] = useState({ correct: 0, total: 0 });
  const inputRef = useRef<HTMLInputElement>(null);

  const byId = useMemo(() => new Map(items.map((i) => [i.word.id, i])), [items]);
  const queue = useMemo(() => order.map((id) => byId.get(id)).filter((i): i is BlankItem => Boolean(i)), [order, byId]);
  const item = queue.length > 0 ? queue[index % queue.length] : undefined;

  useEffect(() => {
    if (!result) inputRef.current?.focus();
  }, [result, index]);

  if (!item) {
    return (
      <EmptyState
        icon="🧩"
        title="Boşluk doldurma için örnek cümle yok"
        text="Kelimelere içinde o kelimenin geçtiği örnek cümleler ekle (tarayıcı bunları otomatik üretir)."
      />
    );
  }

  const check = (event: FormEvent) => {
    event.preventDefault();
    if (!typed.trim() || result) return;
    const outcome = checkTypedAnswer(typed, [item.masked.answer, item.word.english], "en");
    const correct = outcome.result !== "wrong";
    setResult({ verdict: outcome.result, expected: item.masked.answer });
    setScore((s) => ({ correct: s.correct + (correct ? 1 : 0), total: s.total + 1 }));
    if (item.word.example_sentence) speak(item.word.example_sentence);
    void actions.answerWord(item.word.id, { correct });
  };

  const next = () => {
    setResult(null);
    setTyped("");
    setHint(false);
    if (index + 1 >= queue.length) {
      setOrder(shuffle(items.map((i) => i.word.id)));
      setIndex(0);
    } else {
      setIndex((i) => i + 1);
    }
  };

  const hintText = item.masked.answer
    .split("")
    .map((ch, i) => (i === 0 || ch === " " ? ch : "_"))
    .join(" ");

  return (
    <Card className="text-center">
      <div className="mb-3 flex justify-between text-sm font-bold text-slate-500">
        <span>
          Cümle {(index % queue.length) + 1} / {queue.length}
        </span>
        <span className="text-emerald-600">
          ✓ {score.correct} / {score.total}
        </span>
      </div>

      <p className="text-2xl font-bold leading-relaxed text-slate-800 sm:text-3xl" lang="en">
        {item.masked.before}
        {result ? (
          <span
            className={cx(
              "rounded-lg px-2",
              result.verdict === "wrong" ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-700",
            )}
          >
            {item.masked.answer}
          </span>
        ) : (
          <span className="mx-1 inline-block min-w-24 border-b-4 border-dashed border-indigo-400 text-indigo-400">
            {hint ? hintText : " "}
          </span>
        )}
        {item.masked.after}
      </p>
      {item.word.example_translation && <p className="mt-3 text-slate-500">Türkçesi: {item.word.example_translation}</p>}
      <p className="mt-2 text-sm text-slate-400">İpucu: kelimenin Türkçesi “{item.word.turkish}”</p>

      <form onSubmit={check} className="mx-auto mt-5 flex max-w-md flex-col gap-3">
        <input
          ref={inputRef}
          className={cx(inputClass, "min-h-14 text-center text-xl font-bold")}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          disabled={Boolean(result)}
          placeholder="Boşluğa gelen kelime…"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          lang="en"
          aria-label="Boşluğa gelen kelime"
        />
        {!result && (
          <div className="grid grid-cols-2 gap-3">
            <Button variant="secondary" onClick={() => setHint(true)} disabled={hint}>
              💡 Harf ipucu
            </Button>
            <Button type="submit" disabled={!typed.trim()}>
              Kontrol Et
            </Button>
          </div>
        )}
      </form>

      {result && (
        <div className="mx-auto mt-4 max-w-md space-y-3">
          <p
            className={cx(
              "animate-pop rounded-2xl p-3 font-bold",
              result.verdict === "correct" && "bg-emerald-50 text-emerald-700",
              result.verdict === "close" && "bg-amber-50 text-amber-700",
              result.verdict === "wrong" && "bg-rose-50 text-rose-700",
            )}
          >
            {result.verdict === "correct" && "🎉 Süper! Doğru kelime."}
            {result.verdict === "close" && `👌 Çok yaklaştın! Doğru yazımı: ${result.expected}`}
            {result.verdict === "wrong" && `💡 Doğru cevap: ${result.expected}`}
          </p>
          {item.word.example_sentence && <SpeakButtons text={item.word.example_sentence} />}
          <Button size="lg" className="w-full" onClick={next} autoFocus>
            Sıradaki cümle →
          </Button>
        </div>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Kendi cümleni kur                                                   */
/* ------------------------------------------------------------------ */

function OwnSentence({ words }: { words: VocabularyWord[] }) {
  const notify = useToast();
  const sorted = useMemo(() => [...words].sort((a, b) => a.english.localeCompare(b.english, "en")), [words]);
  const [wordId, setWordId] = useState(() => shuffle(words)[0]?.id ?? "");
  const [sentence, setSentence] = useState("");
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<SentenceFeedback | null>(null);
  const [showExample, setShowExample] = useState(false);

  const word = words.find((w) => w.id === wordId) ?? sorted[0];

  const selectWord = (id: string) => {
    setWordId(id);
    setSentence("");
    setFeedback(null);
    setShowExample(false);
  };

  const randomWord = () => {
    const others = words.filter((w) => w.id !== word?.id);
    if (others.length > 0) selectWord(shuffle(others)[0].id);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!word || !sentence.trim()) return;
    setLoading(true);
    setFeedback(null);
    try {
      const result = await apiFetch<SentenceFeedback>("/api/check-sentence", {
        method: "POST",
        body: { word: word.english, turkish: word.turkish, sentence },
      });
      setFeedback(result);
    } catch (error) {
      notify(errorMessage(error), "error");
    } finally {
      setLoading(false);
    }
  };

  if (!word) return null;

  return (
    <Card>
      <div className="flex flex-col gap-3 sm:flex-row">
        <select className={inputClass} value={word.id} onChange={(e) => selectWord(e.target.value)} aria-label="Kelime seç">
          {sorted.map((w) => (
            <option key={w.id} value={w.id}>
              {w.english} – {w.turkish}
            </option>
          ))}
        </select>
        <Button variant="secondary" onClick={randomWord} className="shrink-0">
          🎲 Rastgele kelime
        </Button>
      </div>

      <div className="mt-5 flex flex-col items-center gap-2 rounded-3xl bg-indigo-50 p-5 text-center">
        <p className="text-sm font-bold text-indigo-500">Bu kelimeyle bir cümle kur:</p>
        <p className="text-4xl font-extrabold text-indigo-700" lang="en">
          {word.english}
        </p>
        <p className="text-slate-600">{word.turkish}</p>
        <SpeakButtons text={word.english} />
      </div>

      <form onSubmit={submit} className="mt-5 space-y-3">
        <textarea
          className={cx(inputClass, "min-h-28 resize-y py-3 text-lg")}
          value={sentence}
          onChange={(e) => setSentence(e.target.value)}
          placeholder={`ör. I like ${word.english}.`}
          maxLength={300}
          lang="en"
          spellCheck={false}
          autoCapitalize="sentences"
          aria-label="İngilizce cümlen"
        />
        <div className="grid gap-3 sm:grid-cols-[auto_1fr]">
          {word.example_sentence && (
            <Button variant="ghost" onClick={() => setShowExample((s) => !s)}>
              💡 {showExample ? "Örneği gizle" : "Örnek göster"}
            </Button>
          )}
          <Button type="submit" size="lg" disabled={loading || !sentence.trim()}>
            {loading ? (
              <>
                <Spinner /> Değerlendiriliyor…
              </>
            ) : (
              "🤖 Cümlemi Kontrol Et"
            )}
          </Button>
        </div>
      </form>

      {showExample && word.example_sentence && (
        <div className="mt-3 rounded-2xl bg-slate-50 p-3 text-slate-600">
          <p lang="en">“{word.example_sentence}”</p>
          {word.example_translation && <p className="text-sm text-slate-400">{word.example_translation}</p>}
        </div>
      )}

      {feedback && (
        <div
          className={cx(
            "animate-pop mt-5 space-y-3 rounded-2xl p-4",
            feedback.is_correct ? "bg-emerald-50 ring-1 ring-emerald-200" : "bg-amber-50 ring-1 ring-amber-200",
          )}
          role="status"
        >
          <p className={cx("text-lg font-extrabold", feedback.is_correct ? "text-emerald-700" : "text-amber-700")}>
            {feedback.is_correct ? "🌟 Harika cümle!" : "✏️ Küçük bir düzeltme"}
          </p>
          <p className="text-slate-700">{feedback.feedback}</p>
          {!feedback.uses_word && (
            <p className="text-sm font-semibold text-rose-600">Hedef kelime “{word.english}” cümlede kullanılmamış.</p>
          )}
          {feedback.corrected && (
            <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
              <p className="text-xs font-bold uppercase text-slate-400">Düzeltilmiş hali</p>
              <div className="mt-1 flex items-start justify-between gap-2">
                <p className="text-lg font-semibold text-slate-800" lang="en">
                  {feedback.corrected}
                </p>
                <SpeakButtons text={feedback.corrected} size="sm" />
              </div>
            </div>
          )}
          {!feedback.corrected && <SpeakButtons text={sentence} size="sm" />}
        </div>
      )}
    </Card>
  );
}
