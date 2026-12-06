import {
  DEFAULT_UNIT,
  WORD_STATUSES,
  type ExtractedWord,
  type NewWordInput,
  type VocabularyWord,
  type WordPatch,
  type WordStatus,
} from "./types";

const LIMITS = {
  english: 100,
  turkish: 200,
  unit: 100,
  sentence: 500,
} as const;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Boşlukları sadeleştirir, uzunluğu sınırlar; geçersizse "" döner. */
export function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanOptional(value: unknown, max: number): string | null {
  const text = cleanText(value, max);
  return text.length > 0 ? text : null;
}

function isStatus(value: unknown): value is WordStatus {
  return typeof value === "string" && (WORD_STATUSES as readonly string[]).includes(value);
}

function cleanCount(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.max(0, Math.min(10_000, Math.floor(value)));
}

function cleanDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

export function sanitizeNewWord(input: unknown): NewWordInput | null {
  if (!isRecord(input)) return null;
  const english = cleanText(input.english, LIMITS.english);
  const turkish = cleanText(input.turkish, LIMITS.turkish);
  if (!english || !turkish) return null;
  return {
    english,
    turkish,
    unit: cleanText(input.unit, LIMITS.unit) || DEFAULT_UNIT,
    example_sentence: cleanOptional(input.example_sentence, LIMITS.sentence),
    example_translation: cleanOptional(input.example_translation, LIMITS.sentence),
  };
}

export function sanitizeExtractedWord(input: unknown): ExtractedWord | null {
  const word = sanitizeNewWord(input);
  if (!word) return null;
  return {
    english: word.english,
    turkish: word.turkish,
    example_sentence: word.example_sentence ?? null,
    example_translation: word.example_translation ?? null,
  };
}

/** PATCH gövdesinden yalnızca izin verilen alanları alır. */
export function sanitizePatch(input: unknown): WordPatch {
  if (!isRecord(input)) return {};
  const patch: WordPatch = {};

  if ("english" in input) {
    const v = cleanText(input.english, LIMITS.english);
    if (v) patch.english = v;
  }
  if ("turkish" in input) {
    const v = cleanText(input.turkish, LIMITS.turkish);
    if (v) patch.turkish = v;
  }
  if ("unit" in input) patch.unit = cleanText(input.unit, LIMITS.unit) || DEFAULT_UNIT;
  if ("example_sentence" in input) {
    patch.example_sentence = cleanOptional(input.example_sentence, LIMITS.sentence);
  }
  if ("example_translation" in input) {
    patch.example_translation = cleanOptional(input.example_translation, LIMITS.sentence);
  }
  if (isStatus(input.status)) patch.status = input.status;

  const mistakes = cleanCount(input.mistake_count);
  if (mistakes !== null) patch.mistake_count = mistakes;
  const streak = cleanCount(input.consecutive_correct);
  if (streak !== null) patch.consecutive_correct = streak;
  const review = cleanDate(input.next_review_at);
  if (review) patch.next_review_at = review;

  return patch;
}

/** Yedek dosyasındaki bir satırı tam bir kelime kaydına çevirir. */
export function sanitizeBackupWord(input: unknown, makeId: () => string): VocabularyWord | null {
  if (!isRecord(input)) return null;
  const base = sanitizeNewWord(input);
  if (!base) return null;
  const now = new Date().toISOString();
  return {
    id: isUuid(input.id) ? input.id.toLowerCase() : makeId(),
    english: base.english,
    turkish: base.turkish,
    unit: base.unit ?? DEFAULT_UNIT,
    example_sentence: base.example_sentence ?? null,
    example_translation: base.example_translation ?? null,
    status: isStatus(input.status) ? input.status : "new",
    mistake_count: cleanCount(input.mistake_count) ?? 0,
    consecutive_correct: cleanCount(input.consecutive_correct) ?? 0,
    next_review_at: cleanDate(input.next_review_at) ?? now,
    created_at: cleanDate(input.created_at) ?? now,
    updated_at: cleanDate(input.updated_at) ?? now,
  };
}

/** Yedek dosyasının genel biçimini kontrol eder ve kelime dizisini döndürür. */
export function extractBackupWords(input: unknown): unknown[] | null {
  if (Array.isArray(input)) return input;
  if (isRecord(input) && Array.isArray(input.words)) return input.words;
  return null;
}
