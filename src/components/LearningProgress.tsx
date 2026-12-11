"use client";

import { MASTERY_STREAK, RESCUE_STREAK } from "@/lib/learning";
import type { VocabularyWord } from "@/lib/types";
import { cx } from "./ui";

type ProgressWord = Pick<VocabularyWord, "status" | "mistake_count" | "consecutive_correct">;

/**
 * Kelimenin öğrenme ilerlemesi:
 * - Hata Defteri'ndeyse: mezuniyete kalan doğrular (2 nokta, kırmızı/yeşil)
 * - Değilse: "Öğrenildi" olmaya kalan doğrular (3 nokta)
 */
export function LearningProgress({
  word,
  size = "md",
  showLabel = true,
  tone = "light",
}: {
  word: ProgressWord;
  size?: "sm" | "md";
  showLabel?: boolean;
  tone?: "light" | "dark";
}) {
  if (word.status === "mastered" && word.mistake_count === 0) {
    return (
      <span
        className={cx(
          "inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-extrabold",
          tone === "dark" ? "bg-white/20 text-white" : "bg-emerald-100 text-emerald-700",
        )}
      >
        🏆 Öğrenildi
      </span>
    );
  }

  const inNotebook = word.mistake_count > 0;
  const target = inNotebook ? RESCUE_STREAK : MASTERY_STREAK;
  const filled = Math.min(word.consecutive_correct, target);
  const dot = size === "sm" ? "h-2.5 w-2.5" : "h-3.5 w-3.5";
  // Kartlardaki "Biliyorum" mezun ettirmez; bu yüzden en az 1 sınav doğrusu her zaman gerekir.
  const label = inNotebook
    ? `Sınavda ${Math.max(1, target - filled)} doğru daha → Hata Defteri'nden çık`
    : filled === 0
      ? `Öğrenmek için ${target} kez üst üste doğru bil`
      : `Öğrenilmeye ${target - filled} doğru kaldı`;

  return (
    <span
      className={cx(
        "inline-flex items-center gap-2 text-xs font-bold",
        tone === "dark" ? "text-white/90" : inNotebook ? "text-rose-600" : "text-slate-500",
      )}
      title={label}
      aria-label={label}
    >
      <span className="inline-flex gap-1" aria-hidden>
        {Array.from({ length: target }, (_, i) => (
          <span
            key={i}
            className={cx(
              "rounded-full transition-colors",
              dot,
              i < filled
                ? "bg-emerald-500"
                : tone === "dark"
                  ? "bg-white/30"
                  : inNotebook
                    ? "bg-rose-200"
                    : "bg-slate-200",
            )}
          />
        ))}
      </span>
      {showLabel && <span>{label}</span>}
    </span>
  );
}
