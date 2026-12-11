import type { AiProvider } from "../types";

export type GrammarTopic = "to-be" | "have-got" | "can" | "wh-questions" | "like-present";
export type ExerciseKind = "scramble" | "transform" | "gapfill" | "answer-match";

export const GRAMMAR_TOPIC_IDS: readonly GrammarTopic[] = ["to-be", "have-got", "can", "wh-questions", "like-present"];
export const EXERCISE_KINDS: readonly ExerciseKind[] = ["scramble", "transform", "gapfill", "answer-match"];

/** Hata Defteri'nden çıkmak için gereken ardışık doğru sayısı. */
export const GRAMMAR_RESCUE_STREAK = 2;

interface ExerciseBase {
  /** Banka soruları için sabit ("tb-01"), üretilenler için içerikten türetilir ("gen-…"). */
  id: string;
  topic: GrammarTopic;
  /** Yanlışta gösterilecek kısa Türkçe kural ipucu. */
  hint: string;
  /** Doğru cümlenin Türkçesi (isteğe bağlı). */
  tr?: string | null;
}

/** Kelime balonlarını sıraya dizerek cümle / soru kurma. */
export interface ScrambleExercise extends ExerciseBase {
  kind: "scramble";
  answer: string;
  /** Kabul edilen başka doğru diziliş(ler). */
  alternatives?: string[];
  /** Çeldirici balonlar (ör. "have" / "has"). */
  extra?: string[];
}

/** Düz cümleyi Evet/Hayır ya da Wh- sorusuna çevirme. */
export interface TransformExercise extends ExerciseBase {
  kind: "transform";
  statement: string;
  target: "yes-no" | "wh";
  /** Wh- sorusunda sorulan (vurgulanan) bilgi. */
  focus?: string | null;
  answer: string;
  alternatives?: string[];
  extra?: string[];
}

/** Bağlama göre doğru kalıbı seçme: "___ your sister got blue eyes?" */
export interface GapFillExercise extends ExerciseBase {
  kind: "gapfill";
  /** Tek bir "___" boşluğu içerir. */
  sentence: string;
  options: string[];
  answer: string;
  /** Diyaloğun devamı, ör. "- It is in May." */
  follow?: string | null;
}

/** Verilen cevaba uygun soruyu bulma / kurma. */
export interface AnswerMatchExercise extends ExerciseBase {
  kind: "answer-match";
  /** Öğrenciye gösterilen cevap, ör. "No, he can't." */
  reply: string;
  /** Soru seçenekleri. */
  options: string[];
  /** Doğru soru. */
  answer: string;
}

export type GrammarExercise = ScrambleExercise | TransformExercise | GapFillExercise | AnswerMatchExercise;

/** Kimlik ve açıklamalar hariç alıştırma içeriği (union'ın her üyesi için ayrı ayrı). */
export type ExerciseCore = GrammarExercise extends infer E
  ? E extends GrammarExercise
    ? Omit<E, "id" | "hint" | "tr">
    : never
  : never;

export interface GrammarMistake {
  id: string;
  exercise_key: string;
  topic: GrammarTopic;
  kind: ExerciseKind;
  exercise: GrammarExercise;
  mistake_count: number;
  consecutive_correct: number;
  last_answer: string | null;
  created_at: string;
  updated_at: string;
}

export interface GrammarAttemptResult {
  /** Kayıt güncellendiyse yeni hali; silindiyse ya da hiç yoksa null. */
  mistake: GrammarMistake | null;
  /** Üst üste 2 doğru ile Hata Defteri'nden çıktı mı? */
  removed: boolean;
}

export interface GenerateGrammarResponse {
  exercises: GrammarExercise[];
  provider: AiProvider;
  words_used: string[];
  notice?: string;
}

export interface TopicInfo {
  id: GrammarTopic;
  title: string;
  short: string;
  emoji: string;
  example: string;
  /** Tailwind renk sınıfları (kart vurgusu). */
  tone: string;
}

export const GRAMMAR_TOPICS: TopicInfo[] = [
  {
    id: "to-be",
    title: "am / is / are",
    short: "To Be",
    emoji: "🙋",
    example: "Is she your sister?",
    tone: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  },
  {
    id: "have-got",
    title: "have got / has got",
    short: "Have got",
    emoji: "🎒",
    example: "Has he got a bike?",
    tone: "bg-sky-50 text-sky-700 ring-sky-200",
  },
  {
    id: "can",
    title: "can / can't",
    short: "Can",
    emoji: "🏊",
    example: "Can you swim?",
    tone: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  },
  {
    id: "wh-questions",
    title: "Wh- Soruları",
    short: "Wh- soruları",
    emoji: "❓",
    example: "Where do you live?",
    tone: "bg-amber-50 text-amber-700 ring-amber-200",
  },
  {
    id: "like-present",
    title: "like / love / hate & Do / Does",
    short: "Like & Do/Does",
    emoji: "❤️",
    example: "Does she like chess?",
    tone: "bg-rose-50 text-rose-700 ring-rose-200",
  },
];

export const TOPIC_BY_ID: Record<GrammarTopic, TopicInfo> = Object.fromEntries(
  GRAMMAR_TOPICS.map((t) => [t.id, t]),
) as Record<GrammarTopic, TopicInfo>;

export const KIND_LABELS: Record<ExerciseKind, { label: string; emoji: string; instruction: string }> = {
  scramble: { label: "Kelime Balonları", emoji: "🫧", instruction: "Balonlara sırayla dokunarak cümleyi kur." },
  transform: { label: "Soruya Çevir", emoji: "🔄", instruction: "Cümleyi soru cümlesine çevir." },
  gapfill: { label: "Boşluk Doldur", emoji: "🧩", instruction: "Boşluğa gelecek doğru kalıbı seç." },
  "answer-match": { label: "Cevaba Soru", emoji: "💬", instruction: "Bu cevaba uygun soruyu bul." },
};

/** Konu başına genel kural ipucu (alıştırmada özel ipucu yoksa kullanılır). */
export const TOPIC_HINTS: Record<GrammarTopic, string> = {
  "to-be": "I ile am, he / she / it ve tekil isimlerle is, you / we / they ve çoğul isimlerle are kullanılır. Soru için am / is / are başa gelir.",
  "have-got": "I / you / we / they ile have got, he / she / it ve tekil isimlerle has got kullanılır. Soru: Have / Has + özne + got...?",
  can: "can her özneyle aynıdır ve ondan sonra fiil yalın gelir (can swim). Soru: Can + özne + fiil?",
  "wh-questions": "Soru kelimesi başa gelir: What (ne), Where (nerede), Who (kim), When (ne zaman), What time (saat kaç), How old (kaç yaşında), How many (kaç tane).",
  "like-present": "I / you / we / they ile Do, he / she / it ile Does kullanılır; Does'tan sonra fiil -s almaz. like / love / hate'ten sonra fiil -ing alır.",
};
