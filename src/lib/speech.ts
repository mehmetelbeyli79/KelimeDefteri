"use client";

export const NORMAL_RATE = 1.0;
export const SLOW_RATE = 0.7;

export function isSpeechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

let cachedVoice: SpeechSynthesisVoice | null | undefined;

function pickEnglishVoice(): SpeechSynthesisVoice | null {
  if (cachedVoice) return cachedVoice;
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return null;
  const usVoices = voices.filter((v) => v.lang.replace("_", "-").toLowerCase() === "en-us");
  const preferred =
    usVoices.find((v) => /google|samantha|aria|jenny|natural/i.test(v.name)) ??
    usVoices.find((v) => v.localService) ??
    usVoices[0] ??
    voices.find((v) => v.lang.toLowerCase().startsWith("en")) ??
    null;
  cachedVoice = preferred;
  return preferred;
}

if (isSpeechSupported()) {
  window.speechSynthesis.addEventListener?.("voiceschanged", () => {
    cachedVoice = undefined;
  });
}

/** İngilizce metni en-US sesiyle okur. rate: 1.0 normal, 0.7 yavaş / tane tane. */
export function speak(text: string, rate: number = NORMAL_RATE): void {
  if (!isSpeechSupported() || !text.trim()) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "en-US";
  utterance.rate = rate;
  utterance.pitch = 1;
  const voice = pickEnglishVoice();
  if (voice) utterance.voice = voice;
  synth.speak(utterance);
}
