import { shuffle } from "../learning";
import {
  GRAMMAR_RESCUE_STREAK,
  GRAMMAR_TOPIC_IDS,
  type ExerciseCore,
  type ExerciseKind,
  type GrammarExercise,
  type GrammarTopic,
} from "./types";

/* ------------------------------------------------------------------ */
/* Cümle ↔ balon (token) dönüşümü                                      */
/* ------------------------------------------------------------------ */

const PUNCTUATION_TOKEN = /^[?.!,]+$/;

/** Cümleyi balonlara böler; sondaki ? . ! ayrı bir balon olur ("from" "?"). */
export function tokenize(sentence: string): string[] {
  const words = sentence.replace(/[’`]/g, "'").trim().split(/\s+/).filter(Boolean);
  const tokens: string[] = [];
  words.forEach((word, i) => {
    const match = i === words.length - 1 ? /^(.*?[^?.!])([?.!]+)$/.exec(word) : null;
    if (match) tokens.push(match[1], match[2]);
    else tokens.push(word);
  });
  return tokens;
}

export function isPunctuation(token: string): boolean {
  return PUNCTUATION_TOKEN.test(token);
}

/** Balonları cümleye çevirir: noktalama bitişik, ilk harf büyük. */
export function joinTokens(tokens: string[]): string {
  const text = tokens.reduce((acc, token) => {
    if (!acc) return token;
    return isPunctuation(token) ? acc + token : `${acc} ${token}`;
  }, "");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Cümle başında büyük harfle yazılsa da balonda küçük gösterilecek sözcükler (ipucu vermesin). */
const LOWERCASE_AT_START = new Set([
  "a", "an", "the", "am", "is", "are", "was", "can", "have", "has", "do", "does",
  "what", "where", "who", "when", "how", "which", "why",
  "he", "she", "it", "we", "you", "they", "my", "your", "his", "her", "our", "their", "its",
  "this", "that", "these", "those", "there", "yes", "no", "isn't", "aren't", "can't",
  "haven't", "hasn't", "don't", "doesn't", "penguins", "children",
]);

/** Balonda gösterilecek metin: ilk sözcük büyük harfle ipucu vermesin. */
export function bubbleLabel(token: string, indexInAnswer: number): string {
  if (indexInAnswer === 0 && LOWERCASE_AT_START.has(token.toLowerCase())) return token.toLowerCase();
  return token;
}

export interface Bubble {
  id: number;
  /** Doğru cevaptaki asıl yazım. */
  token: string;
  /** Ekranda görünen yazım. */
  label: string;
}

/** Cevap + çeldirici balonları karıştırır (karışık sıra doğru sıra ile aynı olmasın). */
export function makeBubbles(answer: string, extra: string[] = []): Bubble[] {
  const tokens = tokenize(answer);
  const bubbles: Bubble[] = [
    ...tokens.map((token, i) => ({ id: i, token, label: bubbleLabel(token, i) })),
    ...extra.map((token, i) => ({ id: tokens.length + i, token, label: token })),
  ];
  let mixed = shuffle(bubbles);
  for (let attempt = 0; attempt < 6 && bubbles.length > 2; attempt++) {
    if (mixed.some((b, i) => b.id !== i)) break;
    mixed = shuffle(bubbles);
  }
  return mixed;
}

function sameTokens(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((t, i) => t.toLowerCase() === b[i].toLowerCase());
}

/** Balonlarla kurulan cümle doğru mu? (sıra ve noktalama birebir, büyük/küçük harf önemsiz) */
export function checkBuilt(built: string[], answers: string[]): boolean {
  return answers.some((answer) => sameTokens(built, tokenize(answer)));
}

/* ------------------------------------------------------------------ */
/* Klavyeyle yazılan cevabı kontrol                                    */
/* ------------------------------------------------------------------ */

const CONTRACTIONS: Array<[RegExp, string]> = [
  [/\bi'm\b/g, "i am"],
  [/\bisn't\b/g, "is not"],
  [/\baren't\b/g, "are not"],
  [/\bcan't\b/g, "can not"],
  [/\bcannot\b/g, "can not"],
  [/\bhaven't\b/g, "have not"],
  [/\bhasn't\b/g, "has not"],
  [/\bdon't\b/g, "do not"],
  [/\bdoesn't\b/g, "does not"],
  [/\bit's\b/g, "it is"],
  [/\bwhat's\b/g, "what is"],
  [/\bwhere's\b/g, "where is"],
  [/\bwho's\b/g, "who is"],
  [/\bthey're\b/g, "they are"],
  [/\bwe're\b/g, "we are"],
  [/\byou're\b/g, "you are"],
  [/\bi've\b/g, "i have"],
  [/\bwe've\b/g, "we have"],
  [/\byou've\b/g, "you have"],
  [/\bthey've\b/g, "they have"],
];

/** Karşılaştırma için sadeleştirir: küçük harf, kısaltmalar açılır, noktalama atılır. */
export function normalizeSentence(value: string): string {
  let text = value.toLowerCase().replace(/[’`´]/g, "'");
  for (const [pattern, replacement] of CONTRACTIONS) text = text.replace(pattern, replacement);
  return text
    .replace(/[^a-z0-9çğıöşü':\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export interface TypedCheck {
  correct: boolean;
  /** Puanı etkilemeyen küçük uyarı (ör. soru işareti unutuldu). */
  note?: string;
}

export function checkTyped(input: string, answers: string[]): TypedCheck {
  const given = normalizeSentence(input);
  if (!given) return { correct: false };
  const correct = answers.some((answer) => normalizeSentence(answer) === given);
  if (!correct) return { correct: false };
  const wantsQuestion = answers[0]?.trim().endsWith("?");
  if (wantsQuestion && !input.trim().endsWith("?")) {
    return { correct: true, note: "Soru cümlesinin sonuna soru işareti (?) koymayı unutma." };
  }
  return { correct: true };
}

/* ------------------------------------------------------------------ */
/* Alıştırma yardımcıları                                              */
/* ------------------------------------------------------------------ */

/** Alıştırmanın tam doğru hali (geri bildirimde gösterilir ve seslendirilir). */
export function correctSentence(exercise: GrammarExercise): string {
  switch (exercise.kind) {
    case "scramble":
    case "transform":
      return exercise.answer;
    case "gapfill": {
      const filled = exercise.sentence.replace("___", exercise.answer);
      const sentence = filled.charAt(0).toUpperCase() + filled.slice(1);
      return exercise.follow ? `${sentence} ${exercise.follow}` : sentence;
    }
    case "answer-match":
      return `${exercise.answer} ${exercise.reply}`;
  }
}

/** Seslendirilecek İngilizce metin ("- It is in May." gibi tireler atılır). */
export function speechText(exercise: GrammarExercise): string {
  return correctSentence(exercise).replace(/\s[-–—]\s/g, " ").replace(/^[-–—]\s*/, "");
}

/** Kabul edilen tüm doğru cevaplar. */
export function acceptedAnswers(exercise: GrammarExercise): string[] {
  if (exercise.kind === "scramble" || exercise.kind === "transform") {
    return [exercise.answer, ...(exercise.alternatives ?? [])];
  }
  return [exercise.answer];
}

/** FNV-1a: üretilen alıştırmalar için kısa, kararlı kimlik. */
export function hashString(value: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

export function fingerprintId(exercise: ExerciseCore): string {
  const core = JSON.stringify(exercise, Object.keys(exercise).sort());
  return `gen-${hashString(core.toLowerCase())}`;
}

/* ------------------------------------------------------------------ */
/* Oturum                                                              */
/* ------------------------------------------------------------------ */

export type TopicChoice = GrammarTopic | "mixed";
export type KindChoice = ExerciseKind | "all";

/** Seçime göre soru listesi: karışıkta konular dengeli sırayla gelir. */
export function buildSession(
  pool: readonly GrammarExercise[],
  topic: TopicChoice,
  kind: KindChoice,
  count: number,
): GrammarExercise[] {
  const filtered = pool.filter((e) => (topic === "mixed" || e.topic === topic) && (kind === "all" || e.kind === kind));
  if (topic !== "mixed") return shuffle(filtered).slice(0, count);

  const groups = GRAMMAR_TOPIC_IDS.map((t) => shuffle(filtered.filter((e) => e.topic === t)));
  const result: GrammarExercise[] = [];
  for (let round = 0; result.length < count && groups.some((g) => g.length > round); round++) {
    for (const group of shuffle(groups)) {
      if (group[round] && result.length < count) result.push(group[round]);
    }
  }
  return result;
}

/** Hata Defteri tekrarı: her alıştırma iki kez (iki ayrı turda) sorulur. */
export function buildRescueSession(exercises: readonly GrammarExercise[]): GrammarExercise[] {
  const first = shuffle(exercises);
  const second = shuffle(exercises);
  if (second.length > 1 && second[0].id === first[first.length - 1].id) {
    [second[0], second[1]] = [second[1], second[0]];
  }
  return [...first, ...second];
}

/* ------------------------------------------------------------------ */
/* Gramer Hata Defteri kuralı                                          */
/* ------------------------------------------------------------------ */

export type GrammarAttemptAction =
  | { type: "none" }
  | { type: "remove" }
  | { type: "save"; mistake_count: number; consecutive_correct: number };

/**
 * Yanlış → kaydet / hata +1, seri 0.
 * Doğru → kayıt varsa seri +1; seri 2 olunca kayıt silinir (mezun).
 */
export function applyGrammarAttempt(
  existing: { mistake_count: number; consecutive_correct: number } | null,
  correct: boolean,
): GrammarAttemptAction {
  if (!correct) {
    return { type: "save", mistake_count: (existing?.mistake_count ?? 0) + 1, consecutive_correct: 0 };
  }
  if (!existing) return { type: "none" };
  const streak = existing.consecutive_correct + 1;
  if (streak >= GRAMMAR_RESCUE_STREAK) return { type: "remove" };
  return { type: "save", mistake_count: existing.mistake_count, consecutive_correct: streak };
}
