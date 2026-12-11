"use client";

import { BookOpen, Lightbulb, X } from "lucide-react";
import { useEffect, useState } from "react";
import { GRAMMAR_RULES } from "@/data/grammarRules";
import { TOPIC_BY_ID, type GrammarTopic } from "@/lib/grammar/types";
import { Button, cx } from "../ui";

/** "Kural Kartı" butonu + açılır pencere (mini kopya kâğıdı). */
export function RuleCardButton({
  topic,
  size = "md",
  className,
}: {
  /** Açılınca gösterilecek konu (oturumda o anki sorunun konusu). */
  topic?: GrammarTopic;
  size?: "sm" | "md";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="secondary"
        size={size}
        onClick={() => setOpen(true)}
        className={cx("text-indigo-700 ring-indigo-200", className)}
      >
        <BookOpen className="h-5 w-5" /> Kural Kartı
      </Button>
      {open && <RuleCardModal initialTopic={topic} onClose={() => setOpen(false)} />}
    </>
  );
}

export function RuleCardModal({ initialTopic, onClose }: { initialTopic?: GrammarTopic; onClose: () => void }) {
  const [topic, setTopic] = useState<GrammarTopic>(initialTopic ?? "to-be");
  const card = GRAMMAR_RULES.find((r) => r.topic === topic) ?? GRAMMAR_RULES[0];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Kural Kartı"
      onClick={onClose}
    >
      <div
        className="animate-pop flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-4xl bg-white shadow-2xl sm:rounded-4xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <h2 className="flex items-center gap-2 text-xl font-extrabold text-slate-800">
            <BookOpen className="h-6 w-6 text-indigo-600" /> Kural Kartı
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-2xl text-slate-500 hover:bg-slate-100"
            aria-label="Kapat"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="flex gap-2 overflow-x-auto border-b border-slate-100 px-5 py-3">
          {GRAMMAR_RULES.map((r) => (
            <button
              key={r.topic}
              type="button"
              onClick={() => setTopic(r.topic)}
              className={cx(
                "min-h-10 shrink-0 rounded-full px-4 text-sm font-bold transition-colors",
                r.topic === topic ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200",
              )}
            >
              {TOPIC_BY_ID[r.topic].emoji} {TOPIC_BY_ID[r.topic].short}
            </button>
          ))}
        </div>

        <div className="space-y-5 overflow-y-auto px-5 py-5">
          <div>
            <h3 className="text-2xl font-extrabold text-slate-800" lang="en">
              {card.title}
            </h3>
            <p className="mt-1 text-slate-600">{card.intro}</p>
          </div>

          {card.tables.map(({ caption, table }) => (
            <div key={caption}>
              <p className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-400">{caption}</p>
              <div className="overflow-x-auto rounded-2xl ring-1 ring-slate-200">
                <table className="w-full min-w-md text-left text-sm sm:text-base">
                  <thead className="bg-indigo-50 text-indigo-700">
                    <tr>
                      {table.headers.map((h) => (
                        <th key={h} className="px-3 py-2 font-extrabold">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {table.rows.map((row, i) => (
                      <tr key={i} className="border-t border-slate-100 even:bg-slate-50/60">
                        {row.map((cell, j) => (
                          <td key={j} className={cx("px-3 py-2", j === 0 ? "font-bold text-slate-700" : "text-slate-600")} lang="en">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}

          <div>
            <p className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-400">Soru nasıl kurulur?</p>
            <ul className="space-y-2">
              {card.formulas.map((f) => (
                <li key={f} className="rounded-2xl bg-emerald-50 px-4 py-2 font-bold text-emerald-800">
                  {f}
                </li>
              ))}
            </ul>
          </div>

          <ul className="space-y-2">
            {card.tips.map((tip) => (
              <li key={tip} className="flex gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-amber-900">
                <Lightbulb className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
