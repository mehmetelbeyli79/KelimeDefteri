import type { AnswerInput, VocabularyWord, WordPatch, WordStatus } from "./types";

/** Üst üste bu kadar doğru (ve Hata Defteri'nde değilse) kelime "Öğrenildi" olur. */
export const MASTERY_STREAK = 3;
/** Hata Defteri'nden mezun olmak için gereken ardışık doğru sayısı (sınav / boşluk doldurma). */
export const RESCUE_STREAK = 2;

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
/** Ardışık doğru sayısına göre bir sonraki tekrar aralığı (aralıklı tekrar). */
const REVIEW_INTERVALS = [10 * MINUTE, 1 * DAY, 3 * DAY, 7 * DAY, 14 * DAY, 30 * DAY];

export interface AnswerOutcome {
  patch: WordPatch;
  graduated: boolean;
  mastered: boolean;
}

export function applyAnswer(
  word: Pick<VocabularyWord, "status" | "mistake_count" | "consecutive_correct">,
  { correct, selfReport = false }: AnswerInput,
  now: Date = new Date(),
): AnswerOutcome {
  if (!correct) {
    return {
      patch: {
        mistake_count: word.mistake_count + 1,
        consecutive_correct: 0,
        status: "learning",
        next_review_at: new Date(now.getTime() + REVIEW_INTERVALS[0]).toISOString(),
      },
      graduated: false,
      mastered: false,
    };
  }

  const streak = word.consecutive_correct + 1;
  // Hata Defteri'ndeki kelime, gerçek bir soruyu üst üste 2 kez doğru bilince mezun olur.
  const graduated = !selfReport && word.mistake_count > 0 && streak >= RESCUE_STREAK;
  const mistakes = graduated ? 0 : word.mistake_count;
  const status: WordStatus = mistakes === 0 && streak >= MASTERY_STREAK ? "mastered" : "learning";
  const interval = REVIEW_INTERVALS[Math.min(streak, REVIEW_INTERVALS.length - 1)];

  return {
    patch: {
      consecutive_correct: streak,
      mistake_count: mistakes,
      status,
      next_review_at: new Date(now.getTime() + interval).toISOString(),
    },
    graduated,
    mastered: status === "mastered" && word.status !== "mastered",
  };
}

/* ------------------------------------------------------------------ */
/* Metin karşılaştırma                                                 */
/* ------------------------------------------------------------------ */

export type Lang = "en" | "tr";

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const curr = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = curr;
  }
  return prev[b.length];
}

export function normalizeAnswer(value: string, lang: Lang): string {
  const lowered = lang === "tr" ? value.toLocaleLowerCase("tr-TR") : value.toLowerCase();
  let text = lowered
    .replace(/[’`´]/g, "'")
    .replace(/[^\p{L}\p{N}' ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (lang === "en") text = text.replace(/^(to|a|an|the) /, "");
  return text;
}

/** Türkçe karakterleri sadeleştirir (ş→s, ı→i ...); klavye eksikliğine tolerans için. */
function foldTurkish(value: string): string {
  return value
    .replace(/ç/g, "c")
    .replace(/ğ/g, "g")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ş/g, "s")
    .replace(/ü/g, "u")
    .replace(/â/g, "a")
    .replace(/î/g, "i")
    .replace(/û/g, "u");
}

/** "oynamak, çalmak / (bir şey) yapmak" gibi bir anlamı kabul edilebilir varyantlara böler. */
export function answerVariants(expected: string): string[] {
  const parts = expected
    .split(/[,;/|]/)
    .map((p) => p.replace(/\([^)]*\)/g, " ").trim())
    .filter(Boolean);
  const unique = new Set([expected.trim(), ...parts]);
  return [...unique].filter(Boolean);
}

export type TypedResult =
  | { result: "correct"; canonical: string }
  | { result: "close"; canonical: string }
  | { result: "wrong"; canonical: string };

/**
 * Yazılı cevabı kontrol eder.
 * - Tam eşleşme → correct
 * - 1 harf fark (Levenshtein = 1) veya sadece Türkçe karakter farkı → close (puan kırılmaz)
 */
export function checkTypedAnswer(input: string, expected: string | string[], lang: Lang): TypedResult {
  const expectedList = Array.isArray(expected) ? expected : [expected];
  const variants = expectedList.flatMap(answerVariants);
  const canonical = expectedList[0]?.trim() ?? "";
  const given = normalizeAnswer(input, lang);
  if (!given) return { result: "wrong", canonical };

  let close: string | null = null;
  for (const variant of variants) {
    const target = normalizeAnswer(variant, lang);
    if (!target) continue;
    if (given === target) return { result: "correct", canonical: variant };
    if (close) continue;
    if (foldTurkish(given) === foldTurkish(target)) close = variant;
    else if (target.length >= 3 && levenshtein(given, target) === 1) close = variant;
    else if (target.length >= 3 && levenshtein(foldTurkish(given), foldTurkish(target)) === 1) close = variant;
  }
  return close ? { result: "close", canonical: close } : { result: "wrong", canonical };
}

/* ------------------------------------------------------------------ */
/* Yardımcılar                                                         */
/* ------------------------------------------------------------------ */

export function shuffle<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Çoktan seçmeli soru için, doğru cevaptan farklı 3 çeldirici seçer (önce aynı üniteden). */
export function pickDistractors(
  word: VocabularyWord,
  pool: readonly VocabularyWord[],
  field: "english" | "turkish",
  count = 3,
): string[] {
  const lang: Lang = field === "english" ? "en" : "tr";
  const used = new Set([normalizeAnswer(word[field], lang)]);
  const sameUnit = shuffle(pool.filter((w) => w.id !== word.id && w.unit === word.unit));
  const others = shuffle(pool.filter((w) => w.id !== word.id && w.unit !== word.unit));
  const result: string[] = [];
  for (const candidate of [...sameUnit, ...others]) {
    const key = normalizeAnswer(candidate[field], lang);
    if (used.has(key)) continue;
    used.add(key);
    result.push(candidate[field]);
    if (result.length === count) break;
  }
  return result;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export interface MaskedSentence {
  before: string;
  after: string;
  /** Cümlede geçen biçim (ör. "plays") */
  answer: string;
}

/** Örnek cümlede hedef kelimeyi bulur ve boşluk doldurma için ayırır. */
export function maskWordInSentence(sentence: string, english: string): MaskedSentence | null {
  const target = english.replace(/^(to|a|an|the)\s+/i, "").trim();
  if (!target) return null;
  const pattern = new RegExp(
    `(^|[^\\p{L}])(${escapeRegExp(target)}(?:s|es|ed|d|ing)?)(?=[^\\p{L}]|$)`,
    "iu",
  );
  const match = pattern.exec(sentence);
  if (!match) return null;
  const start = match.index + match[1].length;
  const answer = match[2];
  return {
    before: sentence.slice(0, start),
    after: sentence.slice(start + answer.length),
    answer,
  };
}

export function isDue(word: VocabularyWord, now: number = Date.now()): boolean {
  return Date.parse(word.next_review_at) <= now;
}
