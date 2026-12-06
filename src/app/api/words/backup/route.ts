import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { WORDS_TABLE, getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { dbError, jsonError, readJson, requireDatabase, requirePin } from "@/lib/server";
import type { BackupFile, ImportMode, VocabularyWord } from "@/lib/types";
import { extractBackupWords, sanitizeBackupWord } from "@/lib/validation";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_IMPORT = 5000;
const CHUNK = 500;

/** GET /api/words/backup → tüm kelimeleri JSON yedek dosyası olarak indirir. */
export async function GET(request: Request) {
  const denied = requirePin(request) ?? requireDatabase();
  if (denied) return denied;

  const { data, error } = await getSupabaseAdmin()
    .from(WORDS_TABLE)
    .select("*")
    .order("created_at", { ascending: true })
    .range(0, MAX_IMPORT - 1);
  if (error) return dbError(error);

  const backup: BackupFile = {
    app: "hafiza-defteri",
    version: 1,
    exported_at: new Date().toISOString(),
    words: (data ?? []) as VocabularyWord[],
  };
  const fileName = `hafiza-defteri-yedek-${backup.exported_at.slice(0, 10)}.json`;
  return new NextResponse(JSON.stringify(backup, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="${fileName}"`,
      "cache-control": "no-store",
    },
  });
}

/**
 * POST /api/words/backup
 * Gövde: { mode: "merge" | "replace", backup: BackupFile | VocabularyWord[] }
 * merge: aynı id'li kayıtlar güncellenir, diğerleri eklenir. replace: önce tüm tablo silinir.
 */
export async function POST(request: Request) {
  const denied = requirePin(request) ?? requireDatabase();
  if (denied) return denied;

  const body = (await readJson(request)) as { mode?: unknown; backup?: unknown } | null;
  if (!body || typeof body !== "object") return jsonError(400, "Geçersiz istek gövdesi.");
  const mode: ImportMode = body.mode === "replace" ? "replace" : "merge";

  const rawWords = extractBackupWords(body.backup);
  if (!rawWords) return jsonError(400, "Yedek dosyası tanınmadı (words dizisi bulunamadı).");
  if (rawWords.length > MAX_IMPORT) return jsonError(400, `En fazla ${MAX_IMPORT} kelime içe aktarılabilir.`);

  const seen = new Set<string>();
  const rows = rawWords
    .map((w) => sanitizeBackupWord(w, randomUUID))
    .filter((w): w is VocabularyWord => w !== null && !seen.has(w.id) && Boolean(seen.add(w.id)));
  if (rows.length === 0) return jsonError(400, "Yedekte geçerli kelime bulunamadı.");

  const supabase = getSupabaseAdmin();
  if (mode === "replace") {
    const { error } = await supabase.from(WORDS_TABLE).delete().not("id", "is", null);
    if (error) return dbError(error);
  }

  for (let i = 0; i < rows.length; i += CHUNK) {
    const { error } = await supabase.from(WORDS_TABLE).upsert(rows.slice(i, i + CHUNK), { onConflict: "id" });
    if (error) return dbError(error);
  }

  return NextResponse.json({ imported: rows.length, mode });
}
