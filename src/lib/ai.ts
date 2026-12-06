import "server-only";
import type { AiProvider } from "./types";

/** Google'ın her zaman güncel Flash modeline yönlendirdiği takma ad. */
const GEMINI_DEFAULT_MODEL = "gemini-flash-latest";
const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";
const CLAUDE_DEFAULT_MODEL = "claude-sonnet-5-5";
const AI_TIMEOUT_MS = 55_000;

export interface InlineImage {
  mimeType: string;
  /** Base64 (data URL öneki olmadan) */
  data: string;
}

export function getAiProvider(): AiProvider {
  const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
  const hasClaude = Boolean(process.env.ANTHROPIC_API_KEY?.trim());
  const preferred = process.env.AI_PROVIDER?.trim().toLowerCase();
  if (preferred === "claude" && hasClaude) return "claude";
  if (preferred === "gemini" && hasGemini) return "gemini";
  if (hasGemini) return "gemini";
  if (hasClaude) return "claude";
  return "demo";
}

export class AiError extends Error {}

/** Modelin metin yanıtından JSON'u güvenle ayıklar (kod blokları vb. temizlenir). */
export function parseJsonLoose(text: string): unknown {
  const cleaned = text.replace(/```(?:json)?/gi, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const starts = [cleaned.indexOf("{"), cleaned.indexOf("[")].filter((i) => i >= 0);
    if (starts.length === 0) throw new AiError("Yapay zeka yanıtı JSON içermiyor.");
    const start = Math.min(...starts);
    const end = Math.max(cleaned.lastIndexOf("}"), cleaned.lastIndexOf("]"));
    try {
      return JSON.parse(cleaned.slice(start, end + 1));
    } catch {
      throw new AiError("Yapay zeka yanıtı çözümlenemedi.");
    }
  }
}

/** 404 sonrası Google'dan bulunan ve bu sunucu örneğinde hatırlanan model. */
let discoveredGeminiModel: string | null = null;

function versionOf(name: string): number[] {
  return (name.match(/\d+(?:\.\d+)*/)?.[0] ?? "0").split(".").map(Number);
}

function compareVersionsDesc(a: string, b: string): number {
  const va = versionOf(a);
  const vb = versionOf(b);
  for (let i = 0; i < Math.max(va.length, vb.length); i++) {
    const diff = (vb[i] ?? 0) - (va[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/** Anahtarın erişebildiği modeller arasından görsel + metin için en uygun Flash modelini seçer. */
async function discoverGeminiModel(apiKey: string): Promise<string | null> {
  const response = await fetch(`${GEMINI_BASE}/models?pageSize=1000`, {
    headers: { "x-goog-api-key": apiKey },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    console.error("[gemini] model listesi alınamadı", response.status, (await response.text()).slice(0, 300));
    return null;
  }
  const data = (await response.json()) as {
    models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
  };
  const names = (data.models ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
    .map((m) => (m.name ?? "").replace(/^models\//, ""))
    .filter(Boolean);

  const excluded = /lite|live|tts|image|audio|embed|vision|thinking|exp|robotics|computer|native/i;
  const stableFlash = names.filter((n) => /^gemini-\d+(\.\d+)*-flash$/.test(n)).sort(compareVersionsDesc);
  const anyFlash = names
    .filter((n) => /^gemini-.*flash/.test(n) && !excluded.test(n))
    .sort(compareVersionsDesc);
  const chosen = stableFlash[0] ?? anyFlash[0] ?? null;
  console.info("[gemini] kullanılabilir model seçildi:", chosen);
  return chosen;
}

async function requestGemini(model: string, apiKey: string, parts: Array<Record<string, unknown>>): Promise<Response> {
  return fetch(`${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
    }),
    signal: AbortSignal.timeout(AI_TIMEOUT_MS),
  });
}

async function callGemini(prompt: string, image?: InlineImage): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY!.trim();
  let model = discoveredGeminiModel ?? (process.env.GEMINI_MODEL?.trim() || GEMINI_DEFAULT_MODEL);
  const parts: Array<Record<string, unknown>> = [];
  if (image) parts.push({ inline_data: { mime_type: image.mimeType, data: image.data } });
  parts.push({ text: prompt });

  let response = await requestGemini(model, apiKey, parts);

  // Model kaldırılmış / adı değişmişse: kullanılabilir modelleri sorup bir kez daha dene.
  if (response.status === 404) {
    console.error("[gemini] model bulunamadı:", model, (await response.text()).slice(0, 300));
    const found = await discoverGeminiModel(apiKey);
    if (!found || found === model) {
      throw new AiError(
        `Gemini modeli bulunamadı (${model}). Vercel'de GEMINI_MODEL değişkenine AI Studio'da listelenen güncel bir model adını yazın.`,
      );
    }
    discoveredGeminiModel = found;
    model = found;
    response = await requestGemini(model, apiKey, parts);
  }

  if (!response.ok) {
    const detail = await response.text();
    console.error("[gemini]", model, response.status, detail.slice(0, 500));
    if (response.status === 429) {
      throw new AiError("Gemini ücretsiz kullanım sınırına ulaşıldı. Biraz bekleyip tekrar deneyin.");
    }
    if (response.status === 400 || response.status === 403) {
      throw new AiError(`Gemini isteği reddedildi (${response.status}). API anahtarını kontrol edin.`);
    }
    throw new AiError(`Gemini isteği başarısız oldu (${response.status}, model: ${model}).`);
  }
  const data = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  if (!text) throw new AiError("Gemini boş yanıt döndürdü.");
  return text;
}

async function callClaude(prompt: string, image?: InlineImage): Promise<string> {
  const model = process.env.ANTHROPIC_MODEL?.trim() || CLAUDE_DEFAULT_MODEL;
  const content: Array<Record<string, unknown>> = [];
  if (image) {
    content.push({
      type: "image",
      source: { type: "base64", media_type: image.mimeType, data: image.data },
    });
  }
  content.push({ type: "text", text: prompt });

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY!.trim(),
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 4096,
      temperature: 0.2,
      messages: [{ role: "user", content }],
    }),
    signal: AbortSignal.timeout(AI_TIMEOUT_MS),
  });

  if (!response.ok) {
    const detail = await response.text();
    console.error("[claude]", response.status, detail.slice(0, 500));
    throw new AiError(`Claude isteği başarısız oldu (${response.status}).`);
  }
  const data = (await response.json()) as { content?: Array<{ type: string; text?: string }> };
  const text = data.content?.filter((b) => b.type === "text").map((b) => b.text ?? "").join("") ?? "";
  if (!text) throw new AiError("Claude boş yanıt döndürdü.");
  return text;
}

/** Seçili sağlayıcıya istem gönderir ve JSON yanıtı döndürür. */
export async function generateJson(
  provider: Exclude<AiProvider, "demo">,
  prompt: string,
  image?: InlineImage,
): Promise<unknown> {
  try {
    const text = provider === "gemini" ? await callGemini(prompt, image) : await callClaude(prompt, image);
    return parseJsonLoose(text);
  } catch (error) {
    if (error instanceof AiError) throw error;
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      throw new AiError("Yapay zeka zamanında yanıt vermedi. Lütfen tekrar deneyin.");
    }
    console.error("[ai]", error);
    throw new AiError("Yapay zeka servisine ulaşılamadı.");
  }
}
