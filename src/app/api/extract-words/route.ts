import { NextResponse } from "next/server";
import { AiError, generateJson, getAiProvider } from "@/lib/ai";
import { DEMO_UNIT, DEMO_WORDS } from "@/lib/demoWords";
import { jsonError, readJson, requirePin } from "@/lib/server";
import type { ExtractResponse, ExtractedWord } from "@/lib/types";
import { cleanText, sanitizeExtractedWord } from "@/lib/validation";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
/** ~4 MB görsel (base64 olarak ~5.5 MB) – Vercel gövde sınırının altında kalır. */
const MAX_BASE64_LENGTH = 5_600_000;
const MAX_WORDS = 80;

const EXTRACT_PROMPT = `You are an assistant for a Turkish 5th grade student (10-11 years old) learning English.
The image is a photo of an English textbook page, a workbook page or a handwritten vocabulary list.

Task:
1. Find every English vocabulary word or short phrase that the page teaches (word lists, matching exercises, picture labels, bold words). Ignore page numbers, instructions, people's names and long reading texts unless they are clearly vocabulary.
2. For each item give its Turkish meaning. If the page already shows a Turkish meaning, copy it (fix obvious photo/OCR spelling mistakes). If not, give the most common meaning a 5th grader would learn.
3. Write ONE short, simple English example sentence for each item (A1 level, at most 10 words, about school, family, hobbies, animals, food or daily life). The sentence MUST contain the English item (a plural or verb ending like -s, -ed, -ing is allowed).
4. Give the natural Turkish translation of that sentence.
5. If a unit title is visible (for example "Unit 3: Games and Hobbies"), put it in "unit"; otherwise null.

Use lowercase for English items unless they are proper nouns. Do not repeat the same item.
Respond with ONLY this JSON, no other text:
{"unit": string | null, "words": [{"english": "...", "turkish": "...", "example_sentence": "...", "example_translation": "..."}]}
If there is no vocabulary on the page, respond with {"unit": null, "words": []}.`;

function parseImage(body: unknown): { mimeType: string; data: string } | null {
  if (!body || typeof body !== "object") return null;
  const { image, mimeType } = body as { image?: unknown; mimeType?: unknown };
  if (typeof image !== "string" || image.length === 0) return null;

  const match = /^data:([\w/+.-]+);base64,(.+)$/s.exec(image);
  const type = (match ? match[1] : typeof mimeType === "string" ? mimeType : "image/jpeg").toLowerCase();
  const data = (match ? match[2] : image).replace(/\s/g, "");
  if (!/^[A-Za-z0-9+/]+=*$/.test(data)) return null;
  return { mimeType: type, data };
}

function normalizeResult(raw: unknown): { words: ExtractedWord[]; unit: string | null } {
  const container = Array.isArray(raw) ? { words: raw, unit: null } : (raw as { words?: unknown; unit?: unknown });
  const list = Array.isArray(container?.words) ? container.words : [];
  const seen = new Set<string>();
  const words: ExtractedWord[] = [];
  for (const item of list) {
    const word = sanitizeExtractedWord(item);
    if (!word) continue;
    const key = word.english.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    words.push(word);
    if (words.length >= MAX_WORDS) break;
  }
  const unit = cleanText(container?.unit, 100);
  return { words, unit: unit || null };
}

export async function POST(request: Request) {
  const denied = requirePin(request);
  if (denied) return denied;

  const image = parseImage(await readJson(request));
  if (!image) return jsonError(400, "Görsel bulunamadı. Lütfen bir fotoğraf seçin.");
  if (!ALLOWED_MIME.has(image.mimeType)) {
    return jsonError(415, "Desteklenmeyen görsel türü. JPEG, PNG veya WEBP kullanın.");
  }
  if (image.data.length > MAX_BASE64_LENGTH) {
    return jsonError(413, "Görsel çok büyük. Lütfen daha küçük bir fotoğraf deneyin.");
  }

  const provider = getAiProvider();
  if (provider === "demo") {
    const demo: ExtractResponse = {
      words: DEMO_WORDS,
      unit_hint: DEMO_UNIT,
      provider: "demo",
      notice:
        "Demo modu: GEMINI_API_KEY veya ANTHROPIC_API_KEY tanımlı olmadığı için örnek kelimeler gösteriliyor.",
    };
    return NextResponse.json(demo);
  }

  try {
    const ai = await generateJson(EXTRACT_PROMPT, image);
    const { words, unit } = normalizeResult(ai.data);
    const result: ExtractResponse = {
      words,
      unit_hint: unit,
      provider: ai.provider,
      notice: words.length === 0 ? "Bu sayfada kelime bulunamadı. Daha net bir fotoğraf deneyin." : undefined,
    };
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof AiError ? error.message : "Kelimeler çıkarılırken bir hata oluştu.";
    return jsonError(502, message);
  }
}
