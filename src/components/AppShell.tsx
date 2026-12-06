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

type TabId = "add" | "pool" | "cards" | "quiz" | "sentence" | "mistakes";

const TABS: Array<{ id: TabId; icon: string; label: string }> = [
  { id: "add", icon: "📷", label: "Ekle" },
  { id: "pool", icon: "📚", label: "Kelimeler" },
  { id: "cards", icon: "🃏", label: "Kartlar" },
  { id: "quiz", icon: "🎯", label: "Sınav" },
  { id: "sentence", icon: "✍️", label: "Cümle" },
  { id: "mistakes", icon: "📕", label: "Hata Defteri" },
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

  const lock = () => {
    clearPin();
    window.location.reload();
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-5xl flex-col px-3 pb-24 pt-4 sm:px-6">
      <header className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 text-2xl shadow-md shadow-indigo-200">
            📒
          </span>
          <div>
            <h1 className="text-xl font-extrabold leading-tight text-slate-800 sm:text-2xl">Hafıza Defteri</h1>
            <p className="text-sm text-slate-500">İngilizce kelimelerini öğren, söyle, kullan!</p>
          </div>
        </div>
        {status.pinRequired && (
          <Button variant="ghost" size="sm" onClick={lock} aria-label="Kilitle">
            🔒 <span className="hidden sm:inline">Kilitle</span>
          </Button>
        )}
      </header>

      {(status.storage === "local" || status.ai === "demo") && (
        <div className="mb-4 space-y-1 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">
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

      <StatsBar words={words} onOpenMistakes={() => setTab("mistakes")} />

      <nav
        className="sticky top-0 z-30 -mx-3 mb-4 overflow-x-auto bg-slate-50/90 px-3 py-2 backdrop-blur sm:-mx-6 sm:px-6"
        aria-label="Bölümler"
      >
        <div className="flex min-w-max gap-2">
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
            {tab === "cards" && <Flashcards words={words} onAdd={() => setTab("add")} />}
            {tab === "quiz" && <QuizSetup words={words} actions={actions} onAdd={() => setTab("add")} />}
            {tab === "sentence" && <SentenceWorkshop words={words} actions={actions} onAdd={() => setTab("add")} />}
            {tab === "mistakes" && <MistakeNotebook words={words} actions={actions} />}
          </>
        )}
      </main>
    </div>
  );
}
