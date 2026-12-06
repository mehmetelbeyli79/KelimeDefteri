import "server-only";
import type { AiProvider } from "./types";

/** Google'ın her zaman güncel Flash modeline yönlendirdiği takma ad. */
const GEMINI_DEFAULT_MODEL = "gemini-flash-latest";
const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";
const CLAUDE_DEFAULT_MODEL = "claude-sonnet-5-5";
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
/** Groq'taki görsel destekli modeller (ilk çalışan kullanılır; GROQ_MODEL en başa eklenir). */
const GROQ_VISION_MODELS = [
  "qwen/qwen3.8-27b",
  "qwen/qwen3.6-27b",
  "meta-llama/llama-4-maverick-17b-128e-instruct",
  "meta-llama/llama-4-scout-17b-16e-instruct",
];
/** Bir yapay zeka işleminin (tekrar denemeler dahil) varsayılan toplam süresi. */
const AI_TIMEOUT_MS = 50_000;

export interface InlineImage {
  mimeType: string;
  /** Base64 (data URL öneki olmadan) */
  data: string;
}

type RealProvider = Exclude<AiProvider, "demo">;

/** Anahtarı tanımlı sağlayıcılar, denenecek sırayla (AI_PROVIDER en başa alınır). */
export function getAiProviders(): RealProvider[] {
  const available: RealProvider[] = [];
  if (process.env.GROQ_API_KEY?.trim()) available.push("groq");
  if (process.env.GEMINI_API_KEY?.trim()) available.push("gemini");
  if (process.env.ANTHROPIC_API_KEY?.trim()) available.push("claude");
  const preferred = process.env.AI_PROVIDER?.trim().toLowerCase();
  const index = available.findIndex((p) => p === preferred);
  if (index > 0) available.unshift(...available.splice(index, 1));
  return available;
}

export function getAiProvider(): AiProvider {
  return getAiProviders()[0] ?? "demo";
}

export class AiError extends Error {}

/** Modelin metin yanıtından JSON'u güvenle ayıklar (kod blokları vb. temizlenir). */
export function parseJsonLoose(text: string): unknown {
  const cleaned = text
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/```(?:json)?/gi, "")
    .trim();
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

/** Aynı modelle kısa bekleyip tekrar denenecek geçici hatalar (yoğunluk vb.). */
const RETRY_SAME_MODEL = new Set([500, 503, 504]);
/** Başka bir Flash modeline geçilerek denenecek hatalar. */
const TRY_OTHER_MODEL = new Set([404, 429, 500, 503, 504]);
const MAX_GEMINI_ATTEMPTS = 4;
const MODEL_LIST_TTL_MS = 60 * 60 * 1000;

/** Son başarılı model: aynı sunucu örneğindeki sonraki istekler doğrudan onu kullanır. */
let lastWorkingGeminiModel: string | null = null;
let modelListCache: { at: number; models: string[] } | null = null;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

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

/**
 * Anahtarın erişebildiği, görsel + metin için uygun Flash modellerini
 * en güncelden eskiye sıralar (önce kararlı sürümler, sonra önizlemeler).
 */
async function rankedGeminiModels(apiKey: string): Promise<string[]> {
  if (modelListCache && Date.now() - modelListCache.at < MODEL_LIST_TTL_MS) return modelListCache.models;
  try {
    const response = await fetch(`${GEMINI_BASE}/models?pageSize=1000`, {
      headers: { "x-goog-api-key": apiKey },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      console.error("[gemini] model listesi alınamadı", response.status, (await response.text()).slice(0, 300));
      return [];
    }
    const data = (await response.json()) as {
      models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
    };
    const names = (data.models ?? [])
      .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
      .map((m) => (m.name ?? "").replace(/^models\//, ""))
      .filter(Boolean);

    const excluded = /lite|live|tts|image|audio|embed|vision|thinking|exp|robotics|computer|native/i;
    const stable = names.filter((n) => /^gemini-\d+(\.\d+)*-flash$/.test(n)).sort(compareVersionsDesc);
    const others = names
      .filter((n) => /^gemini-.*flash/.test(n) && !excluded.test(n) && !stable.includes(n))
      .sort(compareVersionsDesc);
    const models = [...stable, ...others];
    modelListCache = { at: Date.now(), models };
    console.info("[gemini] kullanılabilir modeller:", models.join(", "));
    return models;
  } catch (error) {
    console.error("[gemini] model listesi alınamadı", error);
    return [];
  }
}

async function requestGemini(
  model: string,
  apiKey: string,
  parts: Array<Record<string, unknown>>,
  timeoutMs: number,
): Promise<Response> {
  return fetch(`${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
}

function geminiFailure(status: number, model: string): AiError {
  if (status === 404) {
    return new AiError(
      `Gemini modeli bulunamadı (${model}). Vercel'de GEMINI_MODEL değişkenine AI Studio'da listelenen güncel bir model adını yazın.`,
    );
  }
  if (status === 429) return new AiError("Gemini ücretsiz kullanım sınırına ulaşıldı. Birkaç dakika bekleyip tekrar deneyin.");
  if (status >= 500) return new AiError("Gemini şu anda çok yoğun. Birkaç dakika sonra tekrar deneyin.");
  return new AiError(`Gemini isteği başarısız oldu (${status}, model: ${model}).`);
}

async function callGemini(prompt: string, image: InlineImage | undefined, deadline: number): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY!.trim();
  const parts: Array<Record<string, unknown>> = [];
  if (image) parts.push({ inline_data: { mime_type: image.mimeType, data: image.data } });
  parts.push({ text: prompt });

  const tried = new Set<string>();
  let model: string | null = lastWorkingGeminiModel ?? (process.env.GEMINI_MODEL?.trim() || GEMINI_DEFAULT_MODEL);
  let lastStatus = 0;
  let lastModel = model;
  let retriedSameModel = false;
  let fallbacks: string[] | null = null;

  for (let attempt = 0; model && attempt < MAX_GEMINI_ATTEMPTS; attempt++) {
    const remaining = deadline - Date.now();
    if (remaining < 4_000) break;
    tried.add(model);
    lastModel = model;

    const response = await requestGemini(model, apiKey, parts, remaining);
    if (response.ok) {
      const data = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
      if (!text) throw new AiError("Gemini boş yanıt döndürdü.");
      lastWorkingGeminiModel = model;
      return text;
    }

    lastStatus = response.status;
    console.error("[gemini]", model, response.status, (await response.text()).slice(0, 500));

    if (response.status === 400 || response.status === 401 || response.status === 403) {
      throw new AiError(`Gemini isteği reddedildi (${response.status}). API anahtarını kontrol edin.`);
    }
    // Geçici yoğunluk: aynı modeli bir kez, kısa bir beklemeden sonra tekrar dene.
    if (RETRY_SAME_MODEL.has(response.status) && !retriedSameModel) {
      retriedSameModel = true;
      await sleep(1_500);
      continue;
    }
    if (!TRY_OTHER_MODEL.has(response.status)) break;

    // Başka bir Flash modeline geç.
    if (lastWorkingGeminiModel === model) lastWorkingGeminiModel = null;
    fallbacks ??= await rankedGeminiModels(apiKey);
    model = fallbacks.find((m) => !tried.has(m)) ?? null;
    if (model) console.info("[gemini] yedek modele geçiliyor:", model);
  }

  throw geminiFailure(lastStatus, lastModel);
}

/* ------------------------------------------------------------------ */
/* Groq (OpenAI uyumlu)                                                */
/* ------------------------------------------------------------------ */

let lastWorkingGroqModel: string | null = null;

/** Hata metni modelin kaldırıldığını / bulunmadığını / görseli desteklemediğini söylüyor mu? */
function isGroqModelProblem(status: number, body: string): boolean {
  if (status === 404) return true;
  return status === 400 && /model|decommission|not supported|does not support|image/i.test(body);
}

async function callGroq(prompt: string, image: InlineImage | undefined, deadline: number): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY!.trim();
  const configured = process.env.GROQ_MODEL?.trim();
  const candidates = [
    ...new Set([lastWorkingGroqModel, configured, ...GROQ_VISION_MODELS].filter((m): m is string => Boolean(m))),
  ];

  const content: Array<Record<string, unknown>> = [{ type: "text", text: prompt }];
  if (image) content.push({ type: "image_url", image_url: { url: `data:${image.mimeType};base64,${image.data}` } });

  let lastStatus = 0;
  let lastModel = candidates[0];
  let retried = false;

  for (let i = 0; i < candidates.length; ) {
    const model = candidates[i];
    const remaining = deadline - Date.now();
    if (remaining < 3_000) break;
    lastModel = model;

    const response = await fetch(GROQ_URL, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_completion_tokens: 4096,
        messages: [{ role: "user", content }],
      }),
      signal: AbortSignal.timeout(remaining),
    });

    if (response.ok) {
      const data = (await response.json()) as { choices?: Array<{ message?: { content?: string | null } }> };
      const text = data.choices?.[0]?.message?.content ?? "";
      if (!text) throw new AiError("Groq boş yanıt döndürdü.");
      lastWorkingGroqModel = model;
      return text;
    }

    lastStatus = response.status;
    const body = (await response.text()).slice(0, 500);
    console.error("[groq]", model, response.status, body);

    if (response.status === 401 || response.status === 403) {
      throw new AiError(`Groq isteği reddedildi (${response.status}). GROQ_API_KEY değerini kontrol edin.`);
    }
    if (isGroqModelProblem(response.status, body)) {
      if (lastWorkingGroqModel === model) lastWorkingGroqModel = null;
      i++;
      continue;
    }
    if ([429, 500, 502, 503, 504].includes(response.status) && !retried) {
      retried = true;
      await sleep(1_500);
      continue;
    }
    if ([429, 500, 502, 503, 504].includes(response.status)) {
      i++;
      continue;
    }
    break;
  }

  if (lastStatus === 429) throw new AiError("Groq ücretsiz kullanım sınırına ulaşıldı. Birkaç dakika bekleyip tekrar deneyin.");
  if (lastStatus >= 500) throw new AiError("Groq şu anda yanıt veremiyor. Birkaç dakika sonra tekrar deneyin.");
  if (lastStatus === 0) throw new AiError("Groq zamanında yanıt vermedi.");
  throw new AiError(`Groq isteği başarısız oldu (${lastStatus}, model: ${lastModel}). Vercel'de GROQ_MODEL ile güncel bir görsel model adı verin.`);
}

async function callClaude(prompt: string, image: InlineImage | undefined, deadline: number): Promise<string> {
  const model = process.env.ANTHROPIC_MODEL?.trim() || CLAUDE_DEFAULT_MODEL;
  const content: Array<Record<string, unknown>> = [];
  if (image) {
    content.push({
      type: "image",
      source: { type: "base64", media_type: image.mimeType, data: image.data },
    });
  }
  content.push({ type: "text", text: prompt });

  const send = () =>
    fetch("https://api.anthropic.com/v1/messages", {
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
      signal: AbortSignal.timeout(Math.max(1_000, deadline - Date.now())),
    });

  let response = await send();
  // Geçici yoğunlukta (429/500/503/529) bir kez daha dene.
  if ([429, 500, 503, 529].includes(response.status) && deadline - Date.now() > 10_000) {
    console.error("[claude] geçici hata, tekrar deneniyor", response.status);
    await sleep(1_500);
    response = await send();
  }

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

const CALLERS: Record<RealProvider, (prompt: string, image: InlineImage | undefined, deadline: number) => Promise<string>> = {
  groq: callGroq,
  gemini: callGemini,
  claude: callClaude,
};

function toAiError(error: unknown, provider: RealProvider): AiError {
  if (error instanceof AiError) return error;
  if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
    return new AiError("Yapay zeka zamanında yanıt vermedi. Lütfen tekrar deneyin.");
  }
  console.error(`[ai:${provider}]`, error);
  return new AiError("Yapay zeka servisine ulaşılamadı.");
}

export interface AiResult {
  data: unknown;
  provider: RealProvider;
}

/**
 * İstemi anahtarı tanımlı sağlayıcılara sırayla gönderir (Groq → Gemini → Claude);
 * biri yoğun / hatalıysa süre kaldıkça bir sonrakine geçer. JSON yanıtı döndürür.
 */
export async function generateJson(prompt: string, image?: InlineImage, budgetMs: number = AI_TIMEOUT_MS): Promise<AiResult> {
  const providers = getAiProviders();
  if (providers.length === 0) throw new AiError("Yapay zeka anahtarı tanımlı değil.");
  const deadline = Date.now() + budgetMs;
  const errors: string[] = [];

  for (let i = 0; i < providers.length; i++) {
    const provider = providers[i];
    const remaining = deadline - Date.now();
    if (remaining < 4_000) break;
    // Son sağlayıcı değilse kalan sürenin bir kısmını sonrakilere bırak.
    const providerDeadline = i === providers.length - 1 ? deadline : Date.now() + Math.round(remaining * 0.6);
    try {
      const text = await CALLERS[provider](prompt, image, providerDeadline);
      return { data: parseJsonLoose(text), provider };
    } catch (error) {
      const aiError = toAiError(error, provider);
      console.error(`[ai] ${provider} başarısız:`, aiError.message);
      errors.push(aiError.message);
    }
  }

  throw new AiError(errors.length > 0 ? errors.join(" · ") : "Yapay zeka zamanında yanıt vermedi.");
}
