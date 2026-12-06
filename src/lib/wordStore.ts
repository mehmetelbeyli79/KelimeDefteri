"use client";

import { apiFetch } from "./apiClient";
import { applyAnswer } from "./learning";
import {
  DEFAULT_UNIT,
  type AnswerInput,
  type AnswerResult,
  type BackupFile,
  type ImportMode,
  type NewWordInput,
  type StorageMode,
  type VocabularyWord,
  type WordPatch,
} from "./types";
import { extractBackupWords, sanitizeBackupWord, sanitizeNewWord, sanitizePatch } from "./validation";

/** Kelime verisine erişim: Supabase (API üzerinden) veya tarayıcı localStorage. */
export interface WordRepository {
  readonly mode: StorageMode;
  list(): Promise<VocabularyWord[]>;
  add(inputs: NewWordInput[]): Promise<VocabularyWord[]>;
  update(id: string, patch: WordPatch): Promise<VocabularyWord>;
  answer(id: string, input: AnswerInput): Promise<AnswerResult>;
  remove(id: string): Promise<void>;
  exportBackup(): Promise<BackupFile>;
  importBackup(backup: unknown, mode: ImportMode): Promise<number>;
}

class RemoteRepository implements WordRepository {
  readonly mode = "supabase" as const;

  async list() {
    return (await apiFetch<{ words: VocabularyWord[] }>("/api/words")).words;
  }

  async add(inputs: NewWordInput[]) {
    const created: VocabularyWord[] = [];
    for (let i = 0; i < inputs.length; i += 300) {
      const res = await apiFetch<{ words: VocabularyWord[] }>("/api/words", {
        method: "POST",
        body: { words: inputs.slice(i, i + 300) },
      });
      created.push(...res.words);
    }
    return created;
  }

  async update(id: string, patch: WordPatch) {
    return (
      await apiFetch<{ word: VocabularyWord }>(`/api/words/${id}`, { method: "PATCH", body: patch })
    ).word;
  }

  answer(id: string, input: AnswerInput) {
    return apiFetch<AnswerResult>(`/api/words/${id}`, { method: "PATCH", body: { answer: input } });
  }

  async remove(id: string) {
    await apiFetch<{ ok: true }>(`/api/words/${id}`, { method: "DELETE" });
  }

  exportBackup() {
    return apiFetch<BackupFile>("/api/words/backup");
  }

  async importBackup(backup: unknown, mode: ImportMode) {
    return (
      await apiFetch<{ imported: number }>("/api/words/backup", { method: "POST", body: { backup, mode } })
    ).imported;
  }
}

const LOCAL_KEY = "hafiza-defteri.words.v1";

class LocalRepository implements WordRepository {
  readonly mode = "local" as const;

  private read(): VocabularyWord[] {
    try {
      const raw = window.localStorage.getItem(LOCAL_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed)) return [];
      return parsed
        .map((w) => sanitizeBackupWord(w, () => crypto.randomUUID()))
        .filter((w): w is VocabularyWord => w !== null);
    } catch {
      return [];
    }
  }

  private write(words: VocabularyWord[]) {
    window.localStorage.setItem(LOCAL_KEY, JSON.stringify(words));
  }

  private mutate(id: string, patch: WordPatch): VocabularyWord {
    const words = this.read();
    const index = words.findIndex((w) => w.id === id);
    if (index < 0) throw new Error("Kelime bulunamadı.");
    const updated = { ...words[index], ...patch, updated_at: new Date().toISOString() };
    words[index] = updated;
    this.write(words);
    return updated;
  }

  async list() {
    return this.read().sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async add(inputs: NewWordInput[]) {
    const now = new Date().toISOString();
    const created = inputs
      .map(sanitizeNewWord)
      .filter((w) => w !== null)
      .map<VocabularyWord>((w) => ({
        id: crypto.randomUUID(),
        english: w.english,
        turkish: w.turkish,
        unit: w.unit ?? DEFAULT_UNIT,
        example_sentence: w.example_sentence ?? null,
        example_translation: w.example_translation ?? null,
        status: "new",
        mistake_count: 0,
        consecutive_correct: 0,
        next_review_at: now,
        created_at: now,
        updated_at: now,
      }));
    this.write([...this.read(), ...created]);
    return created;
  }

  async update(id: string, patch: WordPatch) {
    return this.mutate(id, sanitizePatch(patch));
  }

  async answer(id: string, input: AnswerInput) {
    const current = this.read().find((w) => w.id === id);
    if (!current) throw new Error("Kelime bulunamadı.");
    const outcome = applyAnswer(current, input);
    return { word: this.mutate(id, outcome.patch), graduated: outcome.graduated, mastered: outcome.mastered };
  }

  async remove(id: string) {
    this.write(this.read().filter((w) => w.id !== id));
  }

  async exportBackup(): Promise<BackupFile> {
    return {
      app: "hafiza-defteri",
      version: 1,
      exported_at: new Date().toISOString(),
      words: this.read().sort((a, b) => a.created_at.localeCompare(b.created_at)),
    };
  }

  async importBackup(backup: unknown, mode: ImportMode) {
    const raw = extractBackupWords(backup);
    if (!raw) throw new Error("Yedek dosyası tanınmadı (words dizisi bulunamadı).");
    const incoming = raw
      .map((w) => sanitizeBackupWord(w, () => crypto.randomUUID()))
      .filter((w): w is VocabularyWord => w !== null);
    if (incoming.length === 0) throw new Error("Yedekte geçerli kelime bulunamadı.");

    const map = new Map<string, VocabularyWord>();
    if (mode === "merge") for (const w of this.read()) map.set(w.id, w);
    for (const w of incoming) map.set(w.id, w);
    this.write([...map.values()]);
    return incoming.length;
  }
}

export function createRepository(mode: StorageMode): WordRepository {
  return mode === "supabase" ? new RemoteRepository() : new LocalRepository();
}
