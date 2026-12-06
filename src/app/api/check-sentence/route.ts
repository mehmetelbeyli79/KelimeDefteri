import { NextResponse } from "next/server";
import { AiError, generateJson, getAiProvider } from "@/lib/ai";
import { maskWordInSentence } from "@/lib/learning";
import { jsonError, readJson, requirePin } from "@/lib/server";
import type { SentenceFeedback } from "@/lib/types";
import { cleanText } from "@/lib/validation";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

function buildPrompt(word: string, meaning: string, sentence: string): string {
  return `You are a kind English teacher for a Turkish 5th grade student (10-11 years old, A1 level).
The student must write an English sentence using the target word.

Target word: ${JSON.stringify(word)}${meaning ? ` (Turkish meaning: ${JSON.stringify(meaning)})` : ""}
Student's sentence: ${JSON.stringify(sentence)}

Evaluate grammar, spelling and meaning at a 5th grade level. Be encouraging; do not punish small things like a missing final period too strictly, but mention them gently.
- "uses_word": true if the target word (or a simple form of it: -s, -es, -ed, -ing) is used correctly in the sentence.
- "is_correct": true if the sentence is grammatically correct, makes sense, and uses the word.
- "feedback": short feedback IN TURKISH (max 2 sentences, simple words, warm and motivating, may include one emoji). If there is a mistake, explain it simply.
- "corrected": the corrected English sentence if anything should change, otherwise null. Keep the student's idea and keep it simple.

Respond with ONLY this JSON:
{"is_correct": boolean, "uses_word": boolean, "feedback": string, "corrected": string | null}`;
}

/** API anahtarı yokken kullanılan basit kural tabanlı değerlendirme. */
function demoFeedback(word: string, sentence: string): SentenceFeedback {
  const usesWord = maskWordInSentence(sentence, word) !== null;
  const words = sentence.split(/\s+/).filter(Boolean);
  const capitalized = /^[A-Z]/.test(sentence);
  const punctuated = /[.!?]$/.test(sentence);

  let corrected: string | null = null;
  if (!capitalized || !punctuated) {
    corrected = sentence.charAt(0).toUpperCase() + sentence.slice(1);
    if (!punctuated) corrected += ".";
  }

  let feedback: string;
  if (!usesWord) feedback = `Cümlende "${word}" kelimesini göremedim. Onu kullanarak tekrar dener misin? 💪`;
  else if (words.length < 3) feedback = "Kelimeyi kullanmışsın, harika! Biraz daha uzun bir cümle kurmayı dene. ✨";
  else if (corrected) feedback = "Çok güzel! Cümleye büyük harfle başlayıp sonuna nokta koymayı unutma. 😊";
  else feedback = "Harika bir cümle! Kelimeyi doğru yerde kullandın. 🌟";

  return {
    is_correct: usesWord && words.length >= 3 && corrected === null,
    uses_word: usesWord,
    feedback: feedback + " (Demo modu: ayrıntılı dil bilgisi kontrolü için yapay zeka anahtarı gerekli.)",
    corrected,
    provider: "demo",
  };
}

export async function POST(request: Request) {
  const denied = requirePin(request);
  if (denied) return denied;

  const body = (await readJson(request)) as { word?: unknown; turkish?: unknown; sentence?: unknown } | null;
  const word = cleanText(body?.word, 100);
  const meaning = cleanText(body?.turkish, 200);
  const sentence = cleanText(body?.sentence, 300);
  if (!word || !sentence) return jsonError(400, "Kelime ve cümle gerekli.");

  const provider = getAiProvider();
  if (provider === "demo") return NextResponse.json(demoFeedback(word, sentence));

  try {
    const ai = await generateJson(buildPrompt(word, meaning, sentence), undefined, 25_000);
    const raw = ai.data as Record<string, unknown> | null;
    const corrected = cleanText(raw?.corrected, 300);
    const result: SentenceFeedback = {
      is_correct: raw?.is_correct === true,
      uses_word: raw?.uses_word === true,
      feedback: cleanText(raw?.feedback, 500) || "Cümleni değerlendirdim, devam et! 🌟",
      corrected: corrected && corrected !== sentence ? corrected : null,
      provider: ai.provider,
    };
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof AiError ? error.message : "Cümle değerlendirilemedi.";
    return jsonError(502, message);
  }
}
