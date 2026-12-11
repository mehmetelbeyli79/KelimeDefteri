import { NextResponse } from "next/server";
import { applyGrammarAttempt } from "@/lib/grammar/engine";
import type { GrammarAttemptResult, GrammarMistake } from "@/lib/grammar/types";
import { sanitizeExercise, sanitizeGrammarMistake } from "@/lib/grammar/validate";
import { dbError, jsonError, readJson, requireDatabase, requirePin } from "@/lib/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { cleanText } from "@/lib/validation";

export const dynamic = "force-dynamic";

const TABLE = "grammar_mistakes";

function toMistake(row: unknown): GrammarMistake | null {
  return sanitizeGrammarMistake(row);
}

/** GET /api/grammar-mistakes → Gramer Hata Defteri'ndeki tüm kayıtlar. */
export async function GET(request: Request) {
  const denied = requirePin(request) ?? requireDatabase();
  if (denied) return denied;

  const { data, error } = await getSupabaseAdmin()
    .from(TABLE)
    .select("*")
    .order("updated_at", { ascending: false })
    .range(0, 999);
  if (error) return dbError(error);
  const mistakes = (data ?? []).map(toMistake).filter((m): m is GrammarMistake => m !== null);
  return NextResponse.json({ mistakes });
}

/**
 * POST /api/grammar-mistakes
 * Gövde: { exercise, correct: boolean, answer?: string }
 * Yanlış → deftere ekle / hata +1. Defterdeyken doğru → seri +1; seri 2 olunca kayıt silinir.
 */
export async function POST(request: Request) {
  const denied = requirePin(request) ?? requireDatabase();
  if (denied) return denied;

  const body = (await readJson(request)) as { exercise?: unknown; correct?: unknown; answer?: unknown } | null;
  if (!body || typeof body.correct !== "boolean") return jsonError(400, "correct alanı (boolean) gerekli.");
  const exercise = sanitizeExercise(body.exercise);
  if (!exercise) return jsonError(400, "Geçersiz alıştırma.");

  const supabase = getSupabaseAdmin();
  const { data: existing, error: readError } = await supabase
    .from(TABLE)
    .select("*")
    .eq("exercise_key", exercise.id)
    .maybeSingle();
  if (readError) return dbError(readError);

  const action = applyGrammarAttempt(existing, body.correct);

  if (action.type === "none") return NextResponse.json({ mistake: null, removed: false } satisfies GrammarAttemptResult);

  if (action.type === "remove") {
    const { error } = await supabase.from(TABLE).delete().eq("exercise_key", exercise.id);
    if (error) return dbError(error);
    return NextResponse.json({ mistake: null, removed: true } satisfies GrammarAttemptResult);
  }

  const answer = cleanText(body.answer, 300);
  const { data, error } = await supabase
    .from(TABLE)
    .upsert(
      {
        exercise_key: exercise.id,
        topic: exercise.topic,
        kind: exercise.kind,
        exercise,
        mistake_count: action.mistake_count,
        consecutive_correct: action.consecutive_correct,
        last_answer: body.correct ? (existing?.last_answer ?? null) : answer || null,
      },
      { onConflict: "exercise_key" },
    )
    .select("*")
    .single();
  if (error) return dbError(error);

  return NextResponse.json({ mistake: toMistake(data), removed: false } satisfies GrammarAttemptResult);
}

/** DELETE /api/grammar-mistakes?key=tb-01 → kaydı elle sil. */
export async function DELETE(request: Request) {
  const denied = requirePin(request) ?? requireDatabase();
  if (denied) return denied;

  const key = cleanText(new URL(request.url).searchParams.get("key"), 60);
  if (!key) return jsonError(400, "key parametresi gerekli.");
  const { error } = await getSupabaseAdmin().from(TABLE).delete().eq("exercise_key", key);
  if (error) return dbError(error);
  return NextResponse.json({ ok: true });
}
