"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { shuffle } from "@/lib/learning";
import type { VocabularyWord } from "@/lib/types";
import type { WordActions } from "./AppShell";
import { LearningProgress } from "./LearningProgress";
import { SpeakButtons } from "./SpeakButtons";
import { useToast } from "./Toast";
import { Button, Card, EmptyState, SectionTitle, Segmented, cx, inputClass } from "./ui";

type FrontSide = "en" | "tr";

/** Bu kadar piksel yatay kaydırma bir "swipe" sayılır. */
const SWIPE_THRESHOLD = 80;

export function Flashcards({
  words,
  actions,
  onAdd,
}: {
  words: VocabularyWord[];
  actions: WordActions;
  onAdd: () => void;
}) {
  const notify = useToast();
  const [unit, setUnit] = useState("");
  const [front, setFront] = useState<FrontSide>("en");
  const [deck, setDeck] = useState<string[]>(() => shuffle(words.map((w) => w.id)));
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  /** Bu turda "Biliyorum" denen kartlar (her kart turda bir kez sayılır). */
  const [known, setKnown] = useState<Set<string>>(() => new Set());
  const [againCount, setAgainCount] = useState(0);
  const [dragX, setDragX] = useState(0);
  const drag = useRef<{ startX: number; startY: number; moved: boolean } | null>(null);

  const units = useMemo(() => [...new Set(words.map((w) => w.unit))].sort(), [words]);
  const byId = useMemo(() => new Map(words.map((w) => [w.id, w])), [words]);
  const cards = useMemo(() => deck.map((id) => byId.get(id)).filter((w): w is VocabularyWord => Boolean(w)), [deck, byId]);
  /** Henüz "Biliyorum" denmemiş kartlar; tur bunlar bitince tamamlanır. */
  const remaining = useMemo(() => cards.filter((c) => !known.has(c.id)), [cards, known]);

  const safeIndex = remaining.length > 0 ? Math.min(index, remaining.length - 1) : 0;
  const card = remaining[safeIndex];
  const finished = cards.length > 0 && remaining.length === 0;

  const restart = (nextUnit: string = unit) => {
    setUnit(nextUnit);
    setDeck(shuffle(words.filter((w) => !nextUnit || w.unit === nextUnit).map((w) => w.id)));
    setIndex(0);
    setFlipped(false);
    setKnown(new Set());
    setAgainCount(0);
  };

  const go = (delta: number) => {
    if (remaining.length === 0) return;
    setFlipped(false);
    setIndex((i) => (Math.min(i, remaining.length - 1) + delta + remaining.length) % remaining.length);
  };

  /** "Tekrar": kartı destenin sonuna taşır, sıradaki karta geçer. */
  const again = () => {
    if (!card) return;
    setFlipped(false);
    setAgainCount((n) => n + 1);
    setDeck((d) => [...d.filter((id) => id !== card.id), card.id]);
  };

  /** "Biliyorum": cevabı kaydeder (öğrenme serisine sayılır) ve kartı turdan çıkarır. */
  const gotIt = () => {
    if (!card) return;
    const current = card;
    setFlipped(false);
    setKnown((set) => new Set(set).add(current.id));
    void actions.answerWord(current.id, { correct: true, selfReport: true }).then((result) => {
      if (result?.mastered) notify(`🏆 "${current.english}" artık öğrenildi!`, "success");
    });
  };

  // Klavye: boşluk/Enter çevirir, sağ ok = biliyorum, sol ok = tekrar
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(target.tagName)) return;
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key === "ArrowRight") gotIt();
      else if (e.key === "ArrowLeft") again();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    drag.current = { startX: e.clientX, startY: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.startX;
    if (Math.abs(dx) > 8) drag.current.moved = true;
    setDragX(dx);
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    drag.current = null;
    setDragX(0);
    if (!state) return;
    const dx = e.clientX - state.startX;
    if (dx > SWIPE_THRESHOLD) gotIt();
    else if (dx < -SWIPE_THRESHOLD) again();
    else if (!state.moved) setFlipped((f) => !f);
  };

  if (words.length === 0) {
    return (
      <EmptyState icon="🃏" title="Kart oluşturmak için kelime lazım" text="Önce birkaç kelime ekle.">
        <Button onClick={onAdd}>📷 Kelime ekle</Button>
      </EmptyState>
    );
  }

  const frontText = card ? (front === "en" ? card.english : card.turkish) : "";
  const backText = card ? (front === "en" ? card.turkish : card.english) : "";
  const swipeHint = dragX > 30 ? "know" : dragX < -30 ? "again" : null;

  return (
    <div className="space-y-4">
      <Card>
        <div className="hidden sm:block">
          <SectionTitle
            icon="🃏"
            title="Bilgi Kartları"
            subtitle="Karta dokun, çevir. Biliyorsan sağa, tekrar görmek istiyorsan sola kaydır."
          />
        </div>
        <div className="grid gap-2 sm:grid-cols-2 sm:gap-3">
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
              { value: "en", label: "Önce İngilizce" },
              { value: "tr", label: "Önce Türkçe" },
            ]}
          />
        </div>
      </Card>

      {cards.length === 0 ? (
        <EmptyState icon="🔍" title="Bu ünitede kart yok" />
      ) : finished ? (
        <Card className="text-center">
          <p className="text-6xl" aria-hidden>
            🎉
          </p>
          <h2 className="mt-2 text-2xl font-extrabold text-slate-800">Desteyi bitirdin!</h2>
          <p className="mt-2 text-slate-600">
            <b className="text-emerald-600">{known.size}</b> kartı bildin
            {againCount > 0 && (
              <>
                , <b className="text-amber-600">{againCount}</b> kez tekrar ettin
              </>
            )}
            .
          </p>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
            Her “Biliyorum” öğrenme ilerlemene sayıldı. Bir kelime 3 kez üst üste bilinince 🏆 Öğrenildi olur.
          </p>
          <Button size="lg" className="mx-auto mt-5 w-full max-w-sm" onClick={() => restart()}>
            🔀 Yeniden karıştır ve başla
          </Button>
        </Card>
      ) : (
        card && (
          <>
            <div className="px-1">
              <div className="mb-1 flex items-center justify-between text-sm font-bold text-slate-500">
                <span>
                  Kalan kart: {remaining.length} / {cards.length}
                </span>
                <span className="text-emerald-600">✓ {known.size} biliyorum</span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${(known.size / cards.length) * 100}%` }}
                />
              </div>
            </div>

            <div className="flip-scene relative mx-auto w-full max-w-xl">
              {/* Kaydırma yönü ipuçları */}
              <div
                className={cx(
                  "pointer-events-none absolute inset-y-0 left-0 z-10 flex items-center pl-4 text-4xl transition-opacity",
                  swipeHint === "again" ? "opacity-100" : "opacity-0",
                )}
                aria-hidden
              >
                ↺
              </div>
              <div
                className={cx(
                  "pointer-events-none absolute inset-y-0 right-0 z-10 flex items-center pr-4 text-4xl transition-opacity",
                  swipeHint === "know" ? "opacity-100" : "opacity-0",
                )}
                aria-hidden
              >
                ✅
              </div>

              <div
                style={{
                  transform: `translateX(${dragX}px) rotate(${dragX / 25}deg)`,
                  transition: dragX !== 0 ? "none" : "transform 0.2s ease-out",
                  touchAction: "pan-y",
                }}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={() => {
                  drag.current = null;
                  setDragX(0);
                }}
              >
                <div
                  role="button"
                  tabIndex={0}
                  aria-label="Kartı çevir"
                  className={cx("flip-card h-80 cursor-pointer select-none sm:h-96", flipped && "is-flipped")}
                >
                  <div
                    className={cx(
                      "flip-face flex flex-col items-center justify-center gap-4 rounded-4xl bg-white p-6 text-center shadow-xl shadow-indigo-100 ring-2 transition-colors",
                      swipeHint === "know" ? "ring-emerald-400" : swipeHint === "again" ? "ring-amber-400" : "ring-slate-100",
                    )}
                  >
                    <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-600">{card.unit}</span>
                    <p
                      className="wrap-break-word text-4xl font-extrabold text-slate-800 sm:text-5xl"
                      lang={front === "en" ? "en" : "tr"}
                    >
                      {frontText}
                    </p>
                    {front === "en" && <SpeakButtons text={card.english} size="lg" />}
                    <LearningProgress word={card} />
                    <p className="text-sm text-slate-400">👆 Dokun: çevir · 👉 Kaydır: biliyorum</p>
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
            </div>

            <div className="mx-auto grid max-w-xl grid-cols-2 gap-3">
              <Button size="lg" variant="warning" onClick={again} className="min-h-16 text-xl">
                ↺ Tekrar
              </Button>
              <Button size="lg" variant="success" onClick={gotIt} className="min-h-16 text-xl">
                ✓ Biliyorum
              </Button>
            </div>
            <div className="flex items-center justify-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => go(-1)} aria-label="Önceki kart">
                ← Önceki
              </Button>
              <Button variant="ghost" size="sm" onClick={() => restart()}>
                🔀 Karıştır
              </Button>
              <Button variant="ghost" size="sm" onClick={() => go(1)} aria-label="Sonraki kart">
                Sonraki →
              </Button>
            </div>
          </>
        )
      )}
    </div>
  );
}
