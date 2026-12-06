import { NextResponse } from "next/server";
import { WORDS_TABLE, getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { dbError, jsonError, readJson, requireDatabase, requirePin } from "@/lib/server";
import { WORD_STATUSES, type VocabularyWord, type WordStatus } from "@/lib/types";
import { sanitizeNewWord } from "@/lib/validation";

export const dynamic = "force-dynamic";

const MAX_BATCH = 300;

/**
 * GET /api/words?unit=...&status=new|learning|mastered&mistakes=1&q=...
 */
export async function GET(request: Request) {
  const denied = requirePin(request) ?? requireDatabase();
  if (denied) return denied;

  const params = new URL(request.url).searchParams;
  let query = getSupabaseAdmin().from(WORDS_TABLE).select("*").order("created_at", { ascending: false });

  const unit = params.get("unit");
  if (unit) query = query.eq("unit", unit);

  const status = params.get("status");
  if (status && (WORD_STATUSES as readonly string[]).includes(status)) {
    query = query.eq("status", status as WordStatus);
  }

  const minMistakes = Number(params.get("mistakes"));
  if (Number.isFinite(minMistakes) && minMistakes > 0) {
    query = query.gte("mistake_count", Math.floor(minMistakes));
  }

  const search = (params.get("q") ?? "").replace(/[,()%*\\]/g, " ").trim().slice(0, 60);
  if (search) query = query.or(`english.ilike.%${search}%,turkish.ilike.%${search}%`);

  const { data, error } = await query.range(0, 4999);
  if (error) return dbError(error);
  return NextResponse.json({ words: (data ?? []) as VocabularyWord[] });
}

/**
 * POST /api/words
 * Gövde: tek kelime { english, turkish, ... } ya da toplu { words: [...] }
 */
export async function POST(request: Request) {
  const denied = requirePin(request) ?? requireDatabase();
  if (denied) return denied;

  const body = await readJson(request);
  const raw: unknown[] =
    body && typeof body === "object" && Array.isArray((body as { words?: unknown }).words)
      ? (body as { words: unknown[] }).words
      : [body];

  if (raw.length > MAX_BATCH) return jsonError(400, `Tek seferde en fazla ${MAX_BATCH} kelime eklenebilir.`);

  const rows = raw.map(sanitizeNewWord).filter((w) => w !== null);
  if (rows.length === 0) return jsonError(400, "Geçerli kelime bulunamadı (İngilizce ve Türkçe alanları zorunlu).");

  const { data, error } = await getSupabaseAdmin().from(WORDS_TABLE).insert(rows).select("*");
  if (error) return dbError(error);
  return NextResponse.json({ words: (data ?? []) as VocabularyWord[] }, { status: 201 });
}
