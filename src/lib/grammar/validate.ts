import { cleanText } from "../validation";
import { fingerprintId, isPunctuation, tokenize } from "./engine";
import {
  EXERCISE_KINDS,
  GRAMMAR_TOPIC_IDS,
  TOPIC_HINTS,
  type ExerciseCore,
  type ExerciseKind,
  type GrammarExercise,
  type GrammarMistake,
  type GrammarTopic,
} from "./types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isGrammarTopic(value: unknown): value is GrammarTopic {
  return typeof value === "string" && (GRAMMAR_TOPIC_IDS as readonly string[]).includes(value);
}

function isKind(value: unknown): value is ExerciseKind {
  return typeof value === "string" && (EXERCISE_KINDS as readonly string[]).includes(value);
}

function textList(value: unknown, maxItems: number, maxLength: number): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    const text = cleanText(item, maxLength);
    if (!text || seen.has(text.toLowerCase())) continue;
    seen.add(text.toLowerCase());
    result.push(text);
    if (result.length >= maxItems) break;
  }
  return result;
}

/** Çeldirici balonlar: tek sözcük, noktalama değil, cevapta zaten olmayan. */
function extraBubbles(value: unknown, answer: string): string[] {
  const answerTokens = new Set(tokenize(answer).map((t) => t.toLowerCase()));
  return textList(value, 3, 20).filter(
    (t) => !/\s/.test(t) && !isPunctuation(t) && !answerTokens.has(t.toLowerCase()),
  );
}

function sentenceOk(sentence: string, minTokens = 2, maxTokens = 16): boolean {
  const count = tokenize(sentence).length;
  return count >= minTokens && count <= maxTokens;
}

function pickOption(options: string[], answer: string): string | null {
  return options.find((o) => o === answer) ?? options.find((o) => o.toLowerCase() === answer.toLowerCase()) ?? null;
}

const ID_RE = /^[a-z0-9][a-z0-9-]{1,40}$/;

/**
 * Bankadan, yapay zekadan veya istemciden gelen bir alıştırmayı doğrular ve temizler.
 * Kurallara uymayan alıştırma null döner (ekrana hiç gelmez).
 */
export function sanitizeExercise(input: unknown, options: { forceFingerprint?: boolean } = {}): GrammarExercise | null {
  if (!isRecord(input) || !isGrammarTopic(input.topic) || !isKind(input.kind)) return null;
  const topic = input.topic;
  const hint = cleanText(input.hint, 300) || TOPIC_HINTS[topic];
  const tr = cleanText(input.tr, 300) || null;

  let exercise: ExerciseCore | null = null;

  switch (input.kind) {
    case "scramble": {
      const answer = cleanText(input.answer, 200);
      if (!answer || !sentenceOk(answer)) return null;
      exercise = {
        kind: "scramble",
        topic,
        answer,
        alternatives: textList(input.alternatives, 3, 200).filter((a) => a !== answer && sentenceOk(a)),
        extra: extraBubbles(input.extra, answer),
      };
      break;
    }
    case "transform": {
      const statement = cleanText(input.statement, 200);
      const answer = cleanText(input.answer, 200);
      const target = input.target === "wh" ? "wh" : input.target === "yes-no" ? "yes-no" : null;
      if (!statement || !answer || !target || !answer.endsWith("?") || !sentenceOk(answer) || !sentenceOk(statement)) {
        return null;
      }
      const focus = cleanText(input.focus, 100);
      exercise = {
        kind: "transform",
        topic,
        statement,
        target,
        focus: focus && statement.toLowerCase().includes(focus.toLowerCase()) ? focus : null,
        answer,
        alternatives: textList(input.alternatives, 3, 200).filter((a) => a !== answer && a.endsWith("?")),
        extra: extraBubbles(input.extra, answer),
      };
      break;
    }
    case "gapfill": {
      const sentence = cleanText(input.sentence, 200).replace(/_{2,}/g, "___");
      if ((sentence.match(/___/g) ?? []).length !== 1) return null;
      const opts = textList(input.options, 4, 30);
      const answer = pickOption(opts, cleanText(input.answer, 30));
      if (opts.length < 2 || !answer) return null;
      exercise = {
        kind: "gapfill",
        topic,
        sentence,
        options: opts,
        answer,
        follow: cleanText(input.follow, 150) || null,
      };
      break;
    }
    case "answer-match": {
      const reply = cleanText(input.reply, 150);
      const opts = textList(input.options, 4, 150);
      const answer = pickOption(opts, cleanText(input.answer, 150));
      if (!reply || opts.length < 2 || !answer || !answer.endsWith("?")) return null;
      exercise = { kind: "answer-match", topic, reply, options: opts, answer };
      break;
    }
  }

  if (!exercise) return null;
  const rawId = typeof input.id === "string" ? input.id.trim().toLowerCase() : "";
  const id = !options.forceFingerprint && ID_RE.test(rawId) ? rawId : fingerprintId(exercise);
  return { ...exercise, id, hint, tr } as GrammarExercise;
}

/** Depodan (localStorage / yedek) okunan bir Hata Defteri kaydını doğrular. */
export function sanitizeGrammarMistake(input: unknown): GrammarMistake | null {
  if (!isRecord(input)) return null;
  const exercise = sanitizeExercise(input.exercise);
  if (!exercise) return null;
  const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
  const date = (v: unknown) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : new Date().toISOString());
  return {
    id: typeof input.id === "string" && input.id ? input.id : exercise.id,
    exercise_key: exercise.id,
    topic: exercise.topic,
    kind: exercise.kind,
    exercise,
    mistake_count: Math.max(1, count(input.mistake_count)),
    consecutive_correct: count(input.consecutive_correct),
    last_answer: cleanText(input.last_answer, 300) || null,
    created_at: date(input.created_at),
    updated_at: date(input.updated_at),
  };
}
