export type WordStatus = "new" | "learning" | "mastered";

export const WORD_STATUSES: readonly WordStatus[] = ["new", "learning", "mastered"] as const;

export const STATUS_LABELS: Record<WordStatus, string> = {
  new: "Yeni",
  learning: "Öğreniliyor",
  mastered: "Öğrenildi",
};

export const DEFAULT_UNIT = "Genel";

export interface VocabularyWord {
  id: string;
  english: string;
  turkish: string;
  unit: string;
  example_sentence: string | null;
  example_translation: string | null;
  status: WordStatus;
  mistake_count: number;
  consecutive_correct: number;
  next_review_at: string;
  created_at: string;
  updated_at: string;
}

export interface NewWordInput {
  english: string;
  turkish: string;
  unit?: string;
  example_sentence?: string | null;
  example_translation?: string | null;
}

export type WordPatch = Partial<
  Pick<
    VocabularyWord,
    | "english"
    | "turkish"
    | "unit"
    | "example_sentence"
    | "example_translation"
    | "status"
    | "mistake_count"
    | "consecutive_correct"
    | "next_review_at"
  >
>;

export interface AnswerInput {
  correct: boolean;
  /** Hata Defteri kurtarma sınavından mı geliyor? (yalnızca bilgi amaçlı) */
  rescue?: boolean;
  /**
   * Öğrencinin kendi beyanı (Kartlar'daki "Biliyorum"): seriyi artırır ama
   * kelimeyi Hata Defteri'nden mezun ettirmez.
   */
  selfReport?: boolean;
}

export interface AnswerResult {
  word: VocabularyWord;
  /** Hata Defteri'nden mezun oldu mu? */
  graduated: boolean;
  /** Bu cevapla "mastered" durumuna geçti mi? */
  mastered: boolean;
}

export interface ExtractedWord {
  english: string;
  turkish: string;
  example_sentence: string | null;
  example_translation: string | null;
}

export type AiProvider = "groq" | "gemini" | "claude" | "demo";

export interface ExtractResponse {
  words: ExtractedWord[];
  unit_hint: string | null;
  provider: AiProvider;
  notice?: string;
}

export interface SentenceFeedback {
  is_correct: boolean;
  uses_word: boolean;
  feedback: string;
  corrected: string | null;
  provider: AiProvider;
}

export type StorageMode = "supabase" | "local";

export interface AppStatus {
  storage: StorageMode;
  ai: AiProvider;
  pinRequired: boolean;
  authorized: boolean;
}

export interface BackupFile {
  app: "hafiza-defteri";
  version: 1;
  exported_at: string;
  words: VocabularyWord[];
}

export type ImportMode = "merge" | "replace";
