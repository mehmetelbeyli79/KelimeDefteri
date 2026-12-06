"use client";

import { useSyncExternalStore, type MouseEvent } from "react";
import { NORMAL_RATE, SLOW_RATE, isSpeechSupported, speak } from "@/lib/speech";
import { cx } from "./ui";

const subscribe = () => () => undefined;

/** Normal hız (1.0x) ve yavaş / tane tane (0.7x) seslendirme butonları. */
export function SpeakButtons({
  text,
  size = "md",
  className,
  tone = "light",
}: {
  text: string;
  size?: "sm" | "md" | "lg";
  className?: string;
  tone?: "light" | "dark";
}) {
  const supported = useSyncExternalStore(subscribe, isSpeechSupported, () => false);

  const play = (rate: number) => (event: MouseEvent) => {
    event.stopPropagation();
    speak(text, rate);
  };

  const sizeClass = size === "sm" ? "h-10 min-w-10 px-2 text-sm" : size === "lg" ? "h-14 min-w-14 px-4 text-lg" : "h-12 min-w-12 px-3";
  const toneClass =
    tone === "dark"
      ? "bg-white/20 text-white hover:bg-white/30"
      : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100 active:bg-indigo-200";

  return (
    <div className={cx("inline-flex shrink-0 gap-1.5", className)}>
      <button
        type="button"
        onClick={play(NORMAL_RATE)}
        disabled={!supported}
        title="Normal hızda dinle (1.0x)"
        aria-label={`"${text}" normal hızda dinle`}
        className={cx("inline-flex items-center justify-center gap-1 rounded-xl font-bold transition-colors disabled:opacity-40", sizeClass, toneClass)}
      >
        🔊<span className="text-xs">1x</span>
      </button>
      <button
        type="button"
        onClick={play(SLOW_RATE)}
        disabled={!supported}
        title="Yavaş / tane tane dinle (0.7x)"
        aria-label={`"${text}" yavaş dinle`}
        className={cx("inline-flex items-center justify-center gap-1 rounded-xl font-bold transition-colors disabled:opacity-40", sizeClass, toneClass)}
      >
        🐢<span className="text-xs">0.7x</span>
      </button>
    </div>
  );
}
