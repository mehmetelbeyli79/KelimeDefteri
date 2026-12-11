"use client";

import { Check, Eraser } from "lucide-react";
import { useState } from "react";
import { joinTokens, makeBubbles, type Bubble } from "@/lib/grammar/engine";
import { Button, cx } from "../ui";

/**
 * Kelime balonlarıyla cümle kurma.
 * Alttaki balona dokun → cümle kutusuna eklenir. Kutudaki balona dokun → yerine döner.
 * Bileşen her alıştırma için `key` ile yeniden oluşturulur (balonlar bir kez karıştırılır).
 */
export function WordBubbles({
  answer,
  extra,
  locked,
  result,
  onSubmit,
}: {
  answer: string;
  extra?: string[];
  /** Cevap verildikten sonra etkileşim kapanır. */
  locked: boolean;
  /** Kontrol sonucu (kutunun rengi için). */
  result: "correct" | "wrong" | null;
  onSubmit: (built: string[], sentence: string) => void;
}) {
  const [bubbles] = useState<Bubble[]>(() => makeBubbles(answer, extra));
  const [placed, setPlaced] = useState<number[]>([]);

  const byId = new Map(bubbles.map((b) => [b.id, b]));
  const placedBubbles = placed.map((id) => byId.get(id)!).filter(Boolean);
  const builtTokens = placedBubbles.map((b) => b.token);

  const add = (id: number) => {
    if (locked || placed.includes(id)) return;
    setPlaced((p) => [...p, id]);
  };
  const removeAt = (index: number) => {
    if (locked) return;
    setPlaced((p) => p.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-4">
      {/* Cümle kutusu */}
      <div
        className={cx(
          "flex min-h-20 flex-wrap items-center gap-2 rounded-3xl border-2 border-dashed p-3 transition-colors",
          result === "correct" && "border-emerald-400 bg-emerald-50",
          result === "wrong" && "border-rose-300 bg-rose-50",
          result === null && (placed.length > 0 ? "border-indigo-300 bg-indigo-50/60" : "border-slate-300 bg-slate-50"),
        )}
        aria-label="Kurduğun cümle"
        aria-live="polite"
      >
        {placedBubbles.length === 0 ? (
          <span className="w-full text-center text-sm font-semibold text-slate-400">
            👇 Balonlara sırayla dokun, cümle burada oluşsun
          </span>
        ) : (
          placedBubbles.map((bubble, index) => (
            <button
              key={`${bubble.id}-${index}`}
              type="button"
              onClick={() => removeAt(index)}
              disabled={locked}
              lang="en"
              className="animate-pop min-h-12 rounded-full bg-indigo-600 px-4 text-lg font-bold text-white shadow-sm transition-transform active:scale-95 disabled:opacity-100"
              aria-label={`${bubble.label} (geri al)`}
            >
              {bubble.label}
            </button>
          ))
        )}
      </div>

      {/* Karışık balonlar */}
      <div className="flex flex-wrap justify-center gap-2" aria-label="Kelime balonları">
        {bubbles.map((bubble) => {
          const used = placed.includes(bubble.id);
          return (
            <button
              key={bubble.id}
              type="button"
              onClick={() => add(bubble.id)}
              disabled={locked || used}
              lang="en"
              className={cx(
                "min-h-12 min-w-12 rounded-full px-4 text-lg font-bold transition-all",
                used
                  ? "border-2 border-dashed border-slate-200 bg-transparent text-transparent"
                  : "bg-white text-slate-700 shadow-sm ring-2 ring-indigo-200 hover:bg-indigo-50 active:scale-95",
                locked && !used && "opacity-60",
              )}
            >
              {bubble.label}
            </button>
          );
        })}
      </div>

      {!locked && (
        <div className="grid grid-cols-[auto_1fr] gap-3">
          <Button variant="secondary" onClick={() => setPlaced([])} disabled={placed.length === 0} aria-label="Temizle">
            <Eraser className="h-5 w-5" /> <span className="hidden sm:inline">Temizle</span>
          </Button>
          <Button size="lg" onClick={() => onSubmit(builtTokens, joinTokens(builtTokens))} disabled={placed.length === 0}>
            <Check className="h-5 w-5" /> Kontrol Et
          </Button>
        </div>
      )}
    </div>
  );
}
