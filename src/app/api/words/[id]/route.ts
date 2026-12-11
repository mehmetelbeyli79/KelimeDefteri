import { NextResponse } from "next/server";
import { applyAnswer } from "@/lib/learning";
import { WORDS_TABLE, getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { dbError, jsonError, readJson, requireDatabase, requirePin } from "@/lib/server";
import type { AnswerResult, VocabularyWord } from "@/lib/types";
import { isUuid, sanitizePatch } from "@/lib/validation";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * PATCH /api/words/:id
 * - { answer: { correct: boolean, rescue?: boolean } } → öğrenme algoritmasını sunucuda uygular
 * - { english?, turkish?, unit?, status?, ... } → doğrudan alan güncellemesi
 */
export async function PATCH(request: Request, context: RouteContext) {
  const denied = requirePin(request) ?? requireDatabase();
  if (denied) return denied;

  const { id } = await context.params;
  if (!isUuid(id)) return jsonError(400, "Geçersiz kelime kimliği.");

  const body = await readJson(request);
  if (!body || typeof body !== "object") return jsonError(400, "Geçersiz istek gövdesi.");
  const supabase = getSupabaseAdmin();

  const answer = (body as { answer?: unknown }).answer;
  if (answer && typeof answer === "object") {
    const { correct, rescue, selfReport } = answer as { correct?: unknown; rescue?: unknown; selfReport?: unknown };
    if (typeof correct !== "boolean") return jsonError(400, "answer.correct boolean olmalı.");

    const { data: current, error: readError } = await supabase
      .from(WORDS_TABLE)
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (readError) return dbError(readError);
    if (!current) return jsonError(404, "Kelime bulunamadı.");

    const outcome = applyAnswer(current as VocabularyWord, {
      correct,
      rescue: rescue === true,
      selfReport: selfReport === true,
    });
    const { data, error } = await supabase
      .from(WORDS_TABLE)
      .update(outcome.patch)
      .eq("id", id)
      .select("*")
      .single();
    if (error) return dbError(error);

    const result: AnswerResult = {
      word: data as VocabularyWord,
      graduated: outcome.graduated,
      mastered: outcome.mastered,
    };
    return NextResponse.json(result);
  }

  const patch = sanitizePatch(body);
  if (Object.keys(patch).length === 0) return jsonError(400, "Güncellenecek geçerli alan yok.");

  const { data, error } = await supabase.from(WORDS_TABLE).update(patch).eq("id", id).select("*").maybeSingle();
  if (error) return dbError(error);
  if (!data) return jsonError(404, "Kelime bulunamadı.");
  return NextResponse.json({ word: data as VocabularyWord });
}

/** DELETE /api/words/:id */
export async function DELETE(request: Request, context: RouteContext) {
  const denied = requirePin(request) ?? requireDatabase();
  if (denied) return denied;

  const { id } = await context.params;
  if (!isUuid(id)) return jsonError(400, "Geçersiz kelime kimliği.");

  const { error } = await getSupabaseAdmin().from(WORDS_TABLE).delete().eq("id", id);
  if (error) return dbError(error);
  return NextResponse.json({ ok: true });
}
