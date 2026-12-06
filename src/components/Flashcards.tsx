"use client";

import { useEffect, useMemo, useState } from "react";
import { shuffle } from "@/lib/learning";
import type { VocabularyWord } from "@/lib/types";
import { SpeakButtons } from "./SpeakButtons";
import { Button, Card, EmptyState, SectionTitle, Segmented, cx, inputClass } from "./ui";

type FrontSide = "en" | "tr";

export function Flashcards({ words, onAdd }: { words: VocabularyWord[]; onAdd: () => void }) {
  const [unit, setUnit] = useState("");
  const [front, setFront] = useState<FrontSide>("en");
  const [deck, setDeck] = useState<string[]>(() => shuffle(words.map((w) => w.id)));
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState(0);

  const units = useMemo(() => [...new Set(words.map((w) => w.unit))].sort(), [words]);
  const byId = useMemo(() => new Map(words.map((w) => [w.id, w])), [words]);
  const cards = useMemo(() => deck.map((id) => byId.get(id)).filter((w): w is VocabularyWord => Boolean(w)), [deck, byId]);

  const safeIndex = cards.length > 0 ? Math.min(index, cards.length - 1) : 0;
  const card = cards[safeIndex];

  const restart = (nextUnit: string) => {
    setUnit(nextUnit);
    setDeck(shuffle(words.filter((w) => !nextUnit || w.unit === nextUnit).map((w) => w.id)));
    setIndex(0);
    setFlipped(false);
    setKnown(0);
  };

  const go = (delta: number) => {
    if (cards.length === 0) return;
    setFlipped(false);
    setIndex((i) => (Math.min(i, cards.length - 1) + delta + cards.length) % cards.length);
  };

  /** "Tekrar göster": kartı destenin sonuna taşır. */
  const again = () => {
    if (!card) return;
    setFlipped(false);
    setDeck((d) => [...d.filter((id) => id !== card.id), card.id]);
  };

  const gotIt = () => {
    setKnown((k) => k + 1);
    go(1);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(target.tagName)) return;
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (words.length === 0) {
    return (
      <EmptyState icon="🃏" title="Kart oluşturmak için kelime lazım" text="Önce birkaç kelime ekle.">
        <Button onClick={onAdd}>📷 Kelime ekle</Button>
      </EmptyState>
    );
  }

  const frontText = card ? (front === "en" ? card.english : card.turkish) : "";
  const backText = card ? (front === "en" ? card.turkish : card.english) : "";

  return (
    <div className="space-y-4">
      <Card>
        <SectionTitle icon="🃏" title="Bilgi Kartları" subtitle="Karta dokun, arkasını çevir. Sesli dinlemeyi unutma!" />
        <div className="grid gap-3 sm:grid-cols-2">
          <select className={inputClass} value={unit} onChange={(e) => restart(e.target.value)} aria-label="Ünite">
            <option value="">Tüm üniteler</option>
            {units.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
          <Segmented<FrontSide>
            value={front}
            onChange={(v) => {
              setFront(v);
              setFlipped(false);
            }}
            options={[
              { value: "en", label: "Ön yüz: English" },
              { value: "tr", label: "Ön yüz: Türkçe" },
            ]}
          />
        </div>
      </Card>

      {card ? (
        <>
          <div className="flex items-center justify-between px-1 text-sm font-bold text-slate-500">
            <span>
              Kart {safeIndex + 1} / {cards.length}
            </span>
            <span className="text-emerald-600">✓ {known} biliyorum</span>
          </div>

          <div className="flip-scene mx-auto w-full max-w-xl">
            <div
              role="button"
              tabIndex={0}
              aria-label="Kartı çevir"
              onClick={() => setFlipped((f) => !f)}
              className={cx("flip-card h-80 cursor-pointer sm:h-96", flipped && "is-flipped")}
            >
              <div className="flip-face flex flex-col items-center justify-center gap-5 rounded-4xl bg-white p-6 text-center shadow-xl shadow-indigo-100 ring-1 ring-slate-200">
                <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-600">{card.unit}</span>
                <p className="wrap-break-word text-4xl font-extrabold text-slate-800 sm:text-5xl" lang={front === "en" ? "en" : "tr"}>
                  {frontText}
                </p>
                {front === "en" && <SpeakButtons text={card.english} size="lg" />}
                <p className="text-sm text-slate-400">👆 Çevirmek için dokun</p>
              </div>

              <div className="flip-face flip-face-back flex flex-col items-center justify-center gap-4 rounded-4xl bg-linear-to-br from-indigo-600 to-indigo-500 p-6 text-center text-white shadow-xl shadow-indigo-200">
                <p className="wrap-break-word text-4xl font-extrabold sm:text-5xl">{backText}</p>
                {front === "tr" && <SpeakButtons text={card.english} size="lg" tone="dark" />}
                {card.example_sentence && (
                  <div className="w-full max-w-md rounded-2xl bg-white/15 p-3">
                    <p className="font-semibold" lang="en">
                      “{card.example_sentence}”
                    </p>
                    {card.example_translation && <p className="mt-1 text-sm text-indigo-100">{card.example_translation}</p>}
                    <SpeakButtons text={card.example_sentence} size="sm" tone="dark" className="mt-2" />
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="mx-auto grid max-w-xl grid-cols-2 gap-3">
            <Button size="lg" variant="warning" onClick={again}>
              ↺ Tekrar göster
            </Button>
            <Button size="lg" variant="success" onClick={gotIt}>
              ✓ Biliyorum
            </Button>
            <Button variant="secondary" onClick={() => go(-1)}>
              ← Önceki
            </Button>
            <Button variant="secondary" onClick={() => go(1)}>
              Sonraki →
            </Button>
          </div>
          <div className="text-center">
            <Button variant="ghost" size="sm" onClick={() => restart(unit)}>
              🔀 Desteyi karıştır
            </Button>
          </div>
        </>
      ) : (
        <EmptyState icon="🔍" title="Bu ünitede kart yok" />
      )}
    </div>
  );
}
