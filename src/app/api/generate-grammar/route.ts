import { NextResponse } from "next/server";
import { AiError, generateJson, getAiProvider } from "@/lib/ai";
import { tokenize } from "@/lib/grammar/engine";
import {
  TOPIC_BY_ID,
  TOPIC_HINTS,
  type GenerateGrammarResponse,
  type GrammarExercise,
  type GrammarTopic,
} from "@/lib/grammar/types";
import { isGrammarTopic, sanitizeExercise } from "@/lib/grammar/validate";
import { shuffle } from "@/lib/learning";
import { dbError, jsonError, readJson, requirePin } from "@/lib/server";
import { WORDS_TABLE, getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabaseAdmin";
import { cleanText } from "@/lib/validation";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_WORDS = 12;
const DEFAULT_COUNT = 8;
const MAX_COUNT = 12;

interface SourceWord {
  english: string;
  turkish: string;
  example_sentence: string | null;
}

function cleanWords(input: unknown): SourceWord[] {
  if (!Array.isArray(input)) return [];
  return input
    .slice(0, 300)
    .map((w) => {
      const r = (w ?? {}) as Record<string, unknown>;
      return {
        english: cleanText(r.english, 100),
        turkish: cleanText(r.turkish, 200),
        example_sentence: cleanText(r.example_sentence, 300) || null,
      };
    })
    .filter((w) => w.english && w.turkish);
}

/** Supabase varsa öğrencinin kelimeleri veritabanından, yoksa istekten (yerel mod) alınır. */
async function loadWords(body: Record<string, unknown>): Promise<SourceWord[] | NextResponse> {
  if (!isSupabaseConfigured()) return cleanWords(body.words);

  let query = getSupabaseAdmin().from(WORDS_TABLE).select("english, turkish, example_sentence, unit").limit(500);
  const unit = cleanText(body.unit, 100);
  if (unit) query = query.eq("unit", unit);
  const { data, error } = await query;
  if (error) return dbError(error);
  return cleanWords(data);
}

/** Örnek cümlenin hangi konuya ait olduğunu kabaca tahmin eder (yedek üretim için). */
function guessTopic(sentence: string): GrammarTopic {
  const s = sentence.toLowerCase();
  if (/^(what|where|who|when|how)\b/.test(s)) return "wh-questions";
  if (/\b(have|has)\s+got\b|\b(haven't|hasn't)\s+got\b/.test(s)) return "have-got";
  if (/\b(can|can't|cannot)\b/.test(s)) return "can";
  if (/\b(am|is|are|isn't|aren't|i'm)\b/.test(s)) return "to-be";
  return "like-present";
}

/** Yapay zeka yokken / hata verdiğinde: öğrencinin örnek cümlelerinden balon alıştırması. */
function exercisesFromExamples(words: SourceWord[], topic: GrammarTopic | "mixed", count: number): GrammarExercise[] {
  const candidates = words.filter((w) => {
    if (!w.example_sentence) return false;
    const n = tokenize(w.example_sentence).length;
    return n >= 3 && n <= 12;
  });
  const scored = shuffle(candidates).map((w) => ({ w, t: guessTopic(w.example_sentence!) }));
  const ordered = topic === "mixed" ? scored : [...scored.filter((x) => x.t === topic), ...scored.filter((x) => x.t !== topic)];

  return ordered
    .slice(0, count)
    .map(({ w, t }) =>
      sanitizeExercise(
        {
          topic: t,
          kind: "scramble",
          answer: w.example_sentence,
          hint: `Bu cümlede “${w.english}” (${w.turkish}) kelimesi geçiyor. ${TOPIC_HINTS[t]}`,
        },
        { forceFingerprint: true },
      ),
    )
    .filter((e): e is GrammarExercise => e !== null);
}

function buildPrompt(words: SourceWord[], topic: GrammarTopic | "mixed", count: number): string {
  const topicText =
    topic === "mixed"
      ? "a balanced mix of ALL five topics"
      : `ONLY this topic: "${topic}" (${TOPIC_BY_ID[topic].title})`;
  const vocabulary = words.map((w) => `${w.english} (${w.turkish})`).join(", ");

  return `You write English grammar exercises for a Turkish 5th grade student (age 10-11, CEFR A1), following the Turkish MEB 5th grade English curriculum.

Topics (use the topic id exactly):
- "to-be": am / is / are — positive, negative (isn't / aren't), questions (Am I / Is she / Are they ...?)
- "have-got": have got / has got — positive, negative (haven't got / hasn't got), questions (Have you got / Has he got ...?)
- "can": can / can't for ability and permission (Can she play chess? I can't swim.)
- "wh-questions": What, Where, Who, When, What time, How old, How many
- "like-present": like / love / hate + verb-ing, simple present daily routines, Do / Does questions

Create ${count} exercises about ${topicText}.
Use these words from the student's vocabulary list in your sentences wherever it is natural: ${vocabulary}

Exercise kinds (mix them, roughly equal numbers) and their exact JSON shapes:
1. {"kind":"scramble","topic":"...","answer":"Can she play chess?","extra":["plays"],"tr":"O satranç oynayabilir mi?","hint":"..."}
   - "answer" is one correct sentence or question (3-10 words). "extra" = 0-2 single wrong words that tempt a typical mistake.
2. {"kind":"transform","topic":"...","statement":"She has got a red bike.","target":"yes-no","answer":"Has she got a red bike?","tr":"...","hint":"..."}
   or {"kind":"transform","topic":"...","statement":"They are in the classroom.","target":"wh","focus":"in the classroom","answer":"Where are they?","tr":"...","hint":"..."}
   - "focus" must be copied exactly from "statement" and is the information the Wh- question asks about. "answer" must end with "?".
3. {"kind":"gapfill","topic":"...","sentence":"___ your sister got blue eyes?","options":["Have","Has","Is","Can"],"answer":"Has","follow":null,"tr":"...","hint":"..."}
   - "sentence" contains exactly one "___". "answer" is one of "options" (3-4 options). For Wh- gaps you may add a reply in "follow", e.g. "- It is in May."
4. {"kind":"answer-match","topic":"...","reply":"No, he can't.","options":["Can he dance?","Can you dance?","Is he your friend?","Has he got a ball?"],"answer":"Can he dance?","tr":"...","hint":"..."}
   - Exactly ONE option is a correct question for "reply"; the others must clearly NOT fit it. "answer" is that option.

Rules:
- Only grammar a 5th grader knows: to be, have got, can, simple present, like/love/hate + -ing. No past or future tenses.
- Sentences are short, natural, correctly capitalised and punctuated.
- "hint": a short, friendly rule explanation IN TURKISH (max 2 sentences) shown when the student makes a mistake, e.g. "Öznen he / she / it olduğunda have got yerine has got kullanılır."
- "tr": the Turkish translation of the correct sentence / question.

Respond with ONLY this JSON: {"exercises":[ ... ]}`;
}

/**
 * POST /api/generate-grammar
 * Gövde: { topic?: GrammarTopic | "mixed", count?: number, unit?: string, words?: [...] (yalnızca yerel mod) }
 */
export async function POST(request: Request) {
  const denied = requirePin(request);
  if (denied) return denied;

  const body = ((await readJson(request)) ?? {}) as Record<string, unknown>;
  const topic: GrammarTopic | "mixed" = isGrammarTopic(body.topic) ? body.topic : "mixed";
  const count = Math.min(MAX_COUNT, Math.max(3, Math.floor(Number(body.count) || DEFAULT_COUNT)));

  const loaded = await loadWords(body);
  if (loaded instanceof NextResponse) return loaded;
  if (loaded.length === 0) {
    return jsonError(400, "Alıştırma üretmek için önce Kelime Havuzu'na birkaç kelime ekle.");
  }

  // Örnek cümlesi olan kelimeler öne alınır; en fazla 12 kelime kullanılır.
  const words = [
    ...shuffle(loaded.filter((w) => w.example_sentence)),
    ...shuffle(loaded.filter((w) => !w.example_sentence)),
  ].slice(0, MAX_WORDS);
  const wordsUsed = words.map((w) => w.english);

  const fallback = (notice: string): NextResponse => {
    const exercises = exercisesFromExamples(loaded, topic, count);
    if (exercises.length === 0) {
      return jsonError(
        502,
        `${notice} Kelimelerinde örnek cümle olmadığı için yedek alıştırma da üretilemedi. Hazır soru bankasıyla çalışabilirsin.`,
      );
    }
    const result: GenerateGrammarResponse = { exercises, provider: "demo", words_used: wordsUsed, notice };
    return NextResponse.json(result);
  };

  if (getAiProvider() === "demo") {
    return fallback("Yapay zeka anahtarı tanımlı olmadığı için alıştırmalar kendi örnek cümlelerinden üretildi.");
  }

  try {
    const ai = await generateJson(buildPrompt(words, topic, count), undefined, 50_000);
    const raw = (ai.data as { exercises?: unknown } | null)?.exercises;
    const list = Array.isArray(raw) ? raw : Array.isArray(ai.data) ? (ai.data as unknown[]) : [];

    const seen = new Set<string>();
    const exercises = list
      .map((item) => {
        const record = (item ?? {}) as Record<string, unknown>;
        // Konu seçildiyse yapay zekanın konu alanına güvenmeden düzelt.
        const withTopic = topic === "mixed" ? record : { ...record, topic };
        return sanitizeExercise(withTopic, { forceFingerprint: true });
      })
      .filter((e): e is GrammarExercise => e !== null && !seen.has(e.id) && Boolean(seen.add(e.id)))
      .slice(0, count);

    if (exercises.length < 3) {
      return fallback("Yapay zekanın ürettiği alıştırmalar yeterince düzgün değildi; kendi örnek cümlelerinden üretildi.");
    }
    const result: GenerateGrammarResponse = { exercises, provider: ai.provider, words_used: wordsUsed };
    return NextResponse.json(result);
  } catch (error) {
    const reason = error instanceof AiError ? error.message : "Yapay zeka yanıt vermedi.";
    console.error("[generate-grammar]", reason);
    return fallback(`Yapay zeka şu an kullanılamıyor (${reason}). Alıştırmalar kendi örnek cümlelerinden üretildi.`);
  }
}
