"use client";

import { apiFetch } from "../apiClient";
import type { StorageMode } from "../types";
import { applyGrammarAttempt } from "./engine";
import type { GrammarAttemptResult, GrammarExercise, GrammarMistake } from "./types";
import { sanitizeGrammarMistake } from "./validate";

/** Gramer Hata Defteri erişimi: Supabase (API üzerinden) veya tarayıcı localStorage. */
export interface GrammarMistakeRepository {
  list(): Promise<GrammarMistake[]>;
  /** Bir cevabı kaydeder: yanlışsa deftere ekler, defterdeyse doğru serisini işler. */
  record(exercise: GrammarExercise, correct: boolean, answer?: string): Promise<GrammarAttemptResult>;
  remove(exerciseKey: string): Promise<void>;
}

class RemoteGrammarRepository implements GrammarMistakeRepository {
  async list() {
    return (await apiFetch<{ mistakes: GrammarMistake[] }>("/api/grammar-mistakes")).mistakes;
  }

  record(exercise: GrammarExercise, correct: boolean, answer?: string) {
    return apiFetch<GrammarAttemptResult>("/api/grammar-mistakes", {
      method: "POST",
      body: { exercise, correct, answer },
    });
  }

  async remove(exerciseKey: string) {
    await apiFetch<{ ok: true }>(`/api/grammar-mistakes?key=${encodeURIComponent(exerciseKey)}`, {
      method: "DELETE",
    });
  }
}

const LOCAL_KEY = "hafiza-defteri.grammar-mistakes.v1";

class LocalGrammarRepository implements GrammarMistakeRepository {
  private read(): GrammarMistake[] {
    try {
      const parsed: unknown = JSON.parse(window.localStorage.getItem(LOCAL_KEY) ?? "[]");
      return Array.isArray(parsed)
        ? parsed.map(sanitizeGrammarMistake).filter((m): m is GrammarMistake => m !== null)
        : [];
    } catch {
      return [];
    }
  }

  private write(list: GrammarMistake[]) {
    window.localStorage.setItem(LOCAL_KEY, JSON.stringify(list));
  }

  async list() {
    return this.read().sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }

  async record(exercise: GrammarExercise, correct: boolean, answer?: string): Promise<GrammarAttemptResult> {
    const list = this.read();
    const index = list.findIndex((m) => m.exercise_key === exercise.id);
    const existing = index >= 0 ? list[index] : null;
    const action = applyGrammarAttempt(existing, correct);

    if (action.type === "none") return { mistake: null, removed: false };
    if (action.type === "remove") {
      this.write(list.filter((m) => m.exercise_key !== exercise.id));
      return { mistake: null, removed: true };
    }

    const now = new Date().toISOString();
    const mistake: GrammarMistake = {
      id: existing?.id ?? crypto.randomUUID(),
      exercise_key: exercise.id,
      topic: exercise.topic,
      kind: exercise.kind,
      exercise,
      mistake_count: action.mistake_count,
      consecutive_correct: action.consecutive_correct,
      last_answer: correct ? (existing?.last_answer ?? null) : (answer?.slice(0, 300) ?? null),
      created_at: existing?.created_at ?? now,
      updated_at: now,
    };
    if (existing) list[index] = mistake;
    else list.push(mistake);
    this.write(list);
    return { mistake, removed: false };
  }

  async remove(exerciseKey: string) {
    this.write(this.read().filter((m) => m.exercise_key !== exerciseKey));
  }
}

export function createGrammarRepository(mode: StorageMode): GrammarMistakeRepository {
  return mode === "supabase" ? new RemoteGrammarRepository() : new LocalGrammarRepository();
}
