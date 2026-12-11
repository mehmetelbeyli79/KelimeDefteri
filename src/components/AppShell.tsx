"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { clearPin, errorMessage } from "@/lib/apiClient";
import type {
  AnswerInput,
  AnswerResult,
  AppStatus,
  BackupFile,
  ImportMode,
  NewWordInput,
  VocabularyWord,
  WordPatch,
} from "@/lib/types";
import { createRepository } from "@/lib/wordStore";
import { Flashcards } from "./Flashcards";
import { GrammarWorkshop } from "./grammar/GrammarWorkshop";
import { ManualAddForm } from "./ManualAddForm";
import { MistakeNotebook } from "./MistakeNotebook";
import { QuizSetup } from "./Quiz";
import { Scanner } from "./Scanner";
import { SentenceWorkshop } from "./SentenceWorkshop";
import { StatsBar } from "./StatsBar";
import { useToast } from "./Toast";
import { WordPool } from "./WordPool";
import { Button, Spinner, cx } from "./ui";

export interface WordActions {
  addWords(inputs: NewWordInput[]): Promise<VocabularyWord[]>;
  updateWord(id: string, patch: WordPatch): Promise<VocabularyWord | null>;
  answerWord(id: string, input: AnswerInput): Promise<AnswerResult | null>;
  deleteWord(id: string): Promise<boolean>;
  exportBackup(): Promise<BackupFile>;
  importBackup(backup: unknown, mode: ImportMode): Promise<number>;
}

type TabId = "add" | "pool" | "cards" | "quiz" | "sentence" | "grammar" | "mistakes";

const TABS: Array<{ id: TabId; icon: string; label: string; short: string }> = [
  { id: "add", icon: "📷", label: "Ekle", short: "Ekle" },
  { id: "pool", icon: "📚", label: "Kelimeler", short: "Kelimeler" },
  { id: "cards", icon: "🃏", label: "Kartlar", short: "Kartlar" },
  { id: "quiz", icon: "🎯", label: "Sınav", short: "Sınav" },
  { id: "sentence", icon: "✍️", label: "Cümle", short: "Cümle" },
  { id: "grammar", icon: "🧩", label: "Cümle & Soru Atölyesi", short: "Atölye" },
  { id: "mistakes", icon: "📕", label: "Hata Defteri", short: "Hatalar" },
];

export function AppShell({ status }: { status: AppStatus }) {
  const notify = useToast();
  const repo = useMemo(() => createRepository(status.storage), [status.storage]);
  const [words, setWords] = useState<VocabularyWord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("pool");

  const reload = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const list = await repo.list();
      setWords(list);
      return list;
    } catch (error) {
      setLoadError(errorMessage(error));
      return null;
    } finally {
      setLoading(false);
    }
  }, [repo]);

  useEffect(() => {
    void reload().then((list) => {
      if (list && list.length === 0) setTab("add");
    });
  }, [reload]);

  const replaceWord = useCallback((word: VocabularyWord) => {
    setWords((list) => list.map((w) => (w.id === word.id ? word : w)));
  }, []);

  const actions = useMemo<WordActions>(
    () => ({
      async addWords(inputs) {
        const created = await repo.add(inputs);
        setWords((list) => [...created, ...list]);
        return created;
      },
      async updateWord(id, patch) {
        try {
          const word = await repo.update(id, patch);
          replaceWord(word);
          return word;
        } catch (error) {
          notify(errorMessage(error), "error");
          return null;
        }
      },
      async answerWord(id, input) {
        try {
          const result = await repo.answer(id, input);
          replaceWord(result.word);
          return result;
        } catch (error) {
          notify("Cevap kaydedilemedi: " + errorMessage(error), "error");
          return null;
        }
      },
      async deleteWord(id) {
        try {
          await repo.remove(id);
          setWords((list) => list.filter((w) => w.id !== id));
          return true;
        } catch (error) {
          notify(errorMessage(error), "error");
          return false;
        }
      },
      exportBackup: () => repo.exportBackup(),
      async importBackup(backup, mode) {
        const count = await repo.importBackup(backup, mode);
        await reload();
        return count;
      },
    }),
    [repo, replaceWord, notify, reload],
  );

  const mistakeCount = useMemo(() => words.filter((w) => w.mistake_count > 0).length, [words]);
  /** Çalışma ekranlarında içerik öne çıksın: istatistik tek satır, uyarılar gizli. */
  const practiceTab =
    tab === "cards" || tab === "quiz" || tab === "sentence" || tab === "grammar" || tab === "mistakes";

  const lock = () => {
    clearPin();
    window.location.reload();
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-5xl flex-col px-3 pb-28 pt-3 sm:px-6 sm:pt-4 lg:pb-12">
      <header className="mb-3 flex items-center justify-between gap-3 sm:mb-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-600 text-xl shadow-md shadow-indigo-200 sm:h-12 sm:w-12 sm:text-2xl">
            📒
          </span>
          <div>
            <h1 className="text-xl font-extrabold leading-tight text-slate-800 sm:text-2xl">Hafıza Defteri</h1>
            <p className="hidden text-sm text-slate-500 sm:block">İngilizce kelimelerini öğren, söyle, kullan!</p>
          </div>
        </div>
        {status.pinRequired && (
          <Button variant="ghost" size="sm" onClick={lock} aria-label="Kilitle">
            🔒 <span className="hidden sm:inline">Kilitle</span>
          </Button>
        )}
      </header>

      {!practiceTab && (status.storage === "local" || status.ai === "demo") && (
        <div className="mb-4 space-y-1 rounded-2xl bg-amber-50 px-4 py-2 text-xs text-amber-800 ring-1 ring-amber-200 sm:text-sm">
          {status.storage === "local" && (
            <p>
              💾 <b>Yerel mod:</b> Supabase tanımlı değil, kelimeler yalnızca bu cihazın tarayıcısında saklanıyor. Yedek
              almayı unutma!
            </p>
          )}
          {status.ai === "demo" && (
            <p>
              🤖 <b>Demo yapay zeka:</b> API anahtarı olmadığı için tarama örnek kelimeler döndürür, cümle kontrolü basit
              kurallarla yapılır.
            </p>
          )}
        </div>
      )}

      <StatsBar
        words={words}
        compact={practiceTab}
        onOpenMistakes={() => setTab("mistakes")}
        onStartQuiz={() => setTab("quiz")}
      />

      {/* Geniş ekran: üst sekmeler */}
      <nav
        className="sticky top-0 z-30 -mx-6 mb-4 hidden bg-slate-50/90 px-6 py-2 backdrop-blur lg:block"
        aria-label="Bölümler"
      >
        <div className="flex flex-wrap gap-2">
          {TABS.map((t) => {
            const active = tab === t.id;
            const isMistakes = t.id === "mistakes";
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "flex min-h-12 items-center gap-2 rounded-2xl px-4 text-base font-bold transition-colors",
                  active
                    ? isMistakes
                      ? "bg-rose-600 text-white shadow-md shadow-rose-200"
                      : "bg-indigo-600 text-white shadow-md shadow-indigo-200"
                    : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100",
                )}
              >
                <span aria-hidden>{t.icon}</span>
                {t.label}
                {isMistakes && mistakeCount > 0 && (
                  <span
                    className={cx(
                      "rounded-full px-2 text-sm",
                      active ? "bg-white/25 text-white" : "bg-rose-100 text-rose-700",
                    )}
                  >
                    {mistakeCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Telefon ve tablet: başparmakla erişilen sabit alt menü */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
        aria-label="Bölümler"
      >
        <div className="mx-auto grid max-w-3xl grid-cols-7">
          {TABS.map((t) => {
            const active = tab === t.id;
            const isMistakes = t.id === "mistakes";
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "relative flex min-h-16 flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition-colors sm:text-xs",
                  active ? (isMistakes ? "text-rose-600" : "text-indigo-600") : "text-slate-500",
                )}
              >
                {active && (
                  <span
                    className={cx("absolute inset-x-3 top-0 h-1 rounded-b-full", isMistakes ? "bg-rose-500" : "bg-indigo-500")}
                    aria-hidden
                  />
                )}
                <span className={cx("text-2xl transition-transform", active && "scale-110")} aria-hidden>
                  {t.icon}
                </span>
                {t.short}
                {isMistakes && mistakeCount > 0 && (
                  <span className="absolute right-1 top-1.5 min-w-5 rounded-full bg-rose-500 px-1 text-[10px] leading-5 text-white">
                    {mistakeCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      <main className="flex-1">
        {loading && words.length === 0 ? (
          <div className="flex justify-center py-16 text-indigo-600">
            <Spinner className="h-10 w-10 border-4" />
          </div>
        ) : loadError ? (
          <div className="rounded-3xl bg-rose-50 p-6 text-center text-rose-700 ring-1 ring-rose-200">
            <p className="font-bold">Kelimeler yüklenemedi</p>
            <p className="mt-1 text-sm">{loadError}</p>
            <Button className="mt-4" variant="danger" onClick={() => void reload()}>
              Tekrar dene
            </Button>
          </div>
        ) : (
          <>
            {tab === "add" && (
              <div className="space-y-4">
                <Scanner words={words} actions={actions} onSaved={() => setTab("pool")} />
                <ManualAddForm words={words} actions={actions} />
              </div>
            )}
            {tab === "pool" && <WordPool words={words} actions={actions} onAdd={() => setTab("add")} />}
            {tab === "cards" && <Flashcards words={words} actions={actions} onAdd={() => setTab("add")} />}
            {tab === "quiz" && <QuizSetup words={words} actions={actions} onAdd={() => setTab("add")} />}
            {tab === "sentence" && <SentenceWorkshop words={words} actions={actions} onAdd={() => setTab("add")} />}
            {tab === "grammar" && <GrammarWorkshop words={words} storage={status.storage} />}
            {tab === "mistakes" && <MistakeNotebook words={words} actions={actions} />}
          </>
        )}
      </main>
    </div>
  );
}
