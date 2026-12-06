"use client";

import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { apiFetch, errorMessage } from "@/lib/apiClient";
import { EXTERNAL_AI_PROMPT, parseWordText } from "@/lib/importText";
import { DEFAULT_UNIT, type ExtractResponse, type ExtractedWord, type VocabularyWord } from "@/lib/types";
import type { WordActions } from "./AppShell";
import { SpeakButtons } from "./SpeakButtons";
import { useToast } from "./Toast";
import { Button, Card, Field, SectionTitle, Spinner, cx, inputClass } from "./ui";

interface PreviewRow {
  key: string;
  selected: boolean;
  english: string;
  turkish: string;
  example_sentence: string;
  example_translation: string;
}

const MAX_SIDE = 2000;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Görsel açılamadı. Farklı bir fotoğraf dene."));
    img.src = src;
  });
}

/** Fotoğrafı küçültüp JPEG'e çevirir: yükleme hızlanır, Vercel gövde sınırı aşılmaz. */
async function compressImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Tarayıcı görseli işleyemedi.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

let rowCounter = 0;
const newKey = () => `row-${Date.now()}-${rowCounter++}`;

export function Scanner({
  words,
  actions,
  onSaved,
}: {
  words: VocabularyWord[];
  actions: WordActions;
  onSaved: () => void;
}) {
  const notify = useToast();
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [image, setImage] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [unit, setUnit] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [skipped, setSkipped] = useState<string[]>([]);

  const existing = useMemo(() => new Set(words.map((w) => w.english.trim().toLowerCase())), [words]);
  const units = useMemo(() => [...new Set(words.map((w) => w.unit))].sort(), [words]);

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      notify("Lütfen bir görsel dosyası seç.", "warning");
      return;
    }
    try {
      setImage(await compressImage(file));
      setRows([]);
      setNotice(null);
    } catch (error) {
      notify(errorMessage(error), "error");
    }
  };

  const toRow = (w: ExtractedWord): PreviewRow => ({
    key: newKey(),
    selected: !existing.has(w.english.toLowerCase()),
    english: w.english,
    turkish: w.turkish,
    example_sentence: w.example_sentence ?? "",
    example_translation: w.example_translation ?? "",
  });

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(EXTERNAL_AI_PROMPT);
      notify("Komut kopyalandı! Fotoğrafla birlikte yapay zeka uygulamasına yapıştır.", "success");
    } catch {
      notify("Otomatik kopyalanamadı; aşağıdaki komutu elle seçip kopyala.", "warning");
    }
  };

  /** Yapıştırılan metni önizleme tablosuna ekler (önceki satırlar korunur). */
  const importText = () => {
    const result = parseWordText(pasteText);
    setSkipped(result.skipped);
    if (result.words.length === 0) {
      notify("Metinde kelime bulunamadı. Her satır “english | türkçe” biçiminde olmalı.", "warning");
      return;
    }
    const known = new Set(rows.map((r) => r.english.trim().toLowerCase()));
    const fresh = result.words.filter((w) => !known.has(w.english.toLowerCase()));
    setRows((list) => [...list, ...fresh.map(toRow)]);
    if (result.unit && !unit) setUnit(result.unit);
    setPasteText("");
    setPasteOpen(false);
    notify(`${fresh.length} kelime önizlemeye eklendi. Kontrol edip kaydet.`, "success");
  };

  const extract = async () => {
    if (!image) return;
    setExtracting(true);
    setNotice(null);
    try {
      const result = await apiFetch<ExtractResponse>("/api/extract-words", {
        method: "POST",
        body: { image },
      });
      setRows(result.words.map(toRow));
      if (result.unit_hint && !unit) setUnit(result.unit_hint);
      setNotice(result.notice ?? null);
      if (result.words.length > 0) notify(`${result.words.length} kelime bulundu! Kontrol edip kaydet.`, "success");
    } catch (error) {
      notify(errorMessage(error), "error");
    } finally {
      setExtracting(false);
    }
  };

  const updateRow = (key: string, patch: Partial<PreviewRow>) =>
    setRows((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const removeRow = (key: string) => setRows((list) => list.filter((r) => r.key !== key));

  const addRow = () =>
    setRows((list) => [
      ...list,
      { key: newKey(), selected: true, english: "", turkish: "", example_sentence: "", example_translation: "" },
    ]);

  const toSave = rows.filter((r) => r.selected && r.english.trim() && r.turkish.trim());
  const allSelected = rows.length > 0 && rows.every((r) => r.selected);

  const save = async () => {
    if (toSave.length === 0) return;
    setSaving(true);
    try {
      const created = await actions.addWords(
        toSave.map((r) => ({
          english: r.english,
          turkish: r.turkish,
          unit: unit.trim() || DEFAULT_UNIT,
          example_sentence: r.example_sentence || null,
          example_translation: r.example_translation || null,
        })),
      );
      notify(`🎉 ${created.length} kelime hafızaya kaydedildi!`, "success");
      setRows([]);
      setImage(null);
      setNotice(null);
      setSkipped([]);
      onSaved();
    } catch (error) {
      notify("Kaydedilemedi: " + errorMessage(error), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <SectionTitle
        icon="📷"
        title="Akıllı Tarayıcı"
        subtitle="Kitap sayfasının fotoğrafını çek ya da başka bir yapay zekadan aldığın listeyi yapıştır."
      />

      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} />
      <input ref={galleryRef} type="file" accept="image/*" className="hidden" onChange={onFile} />

      <div className="grid gap-3 sm:grid-cols-2">
        <Button size="lg" onClick={() => cameraRef.current?.click()}>
          📸 Fotoğraf Çek
        </Button>
        <Button size="lg" variant="secondary" onClick={() => galleryRef.current?.click()}>
          🖼️ Galeriden Seç
        </Button>
        <Button
          size="lg"
          variant={pasteOpen ? "primary" : "secondary"}
          className="sm:col-span-2"
          onClick={() => setPasteOpen((open) => !open)}
        >
          📋 Metin Yapıştır (ChatGPT, Gemini, Excel…)
        </Button>
      </div>

      {pasteOpen && (
        <div className="mt-4 space-y-3 rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200">
          <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-600">
            <li>
              <b>Komutu kopyala</b> ve fotoğraf(lar)la birlikte ChatGPT, Gemini veya Claude uygulamasına yapıştır.
            </li>
            <li>Gelen cevabın tamamını kopyala.</li>
            <li>
              Aşağıya yapıştırıp <b>Önizlemeye Aktar</b> de. Excel tablosu veya “apple - elma” gibi listeler de olur.
            </li>
          </ol>
          <div className="flex flex-wrap gap-2">
            <Button variant="success" onClick={copyPrompt}>
              📄 Komutu Kopyala
            </Button>
            <details className="w-full text-sm text-slate-500">
              <summary className="cursor-pointer py-2 font-semibold">Komutu göster</summary>
              <pre className="mt-1 whitespace-pre-wrap rounded-xl bg-white p-3 text-xs text-slate-600 ring-1 ring-slate-200">
                {EXTERNAL_AI_PROMPT}
              </pre>
            </details>
          </div>
          <textarea
            className={cx(inputClass, "min-h-48 resize-y py-3 font-mono text-sm")}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder={[
              "Ünite: Unit 3: Games and Hobbies",
              "chess | satranç | My brother plays chess. | Ağabeyim satranç oynar.",
              "puzzle | yapboz",
            ].join("\n")}
            spellCheck={false}
            aria-label="Kelime listesini yapıştır"
          />
          <Button size="lg" className="w-full" onClick={importText} disabled={!pasteText.trim()}>
            ⬇️ Önizlemeye Aktar
          </Button>
        </div>
      )}

      {skipped.length > 0 && (
        <details className="mt-4 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">
          <summary className="cursor-pointer font-semibold">
            ⚠️ {skipped.length} satır anlaşılamadı (gerekirse “Satır ekle” ile elle gir)
          </summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {skipped.slice(0, 30).map((line, i) => (
              <li key={i} className="break-all">
                {line}
              </li>
            ))}
          </ul>
        </details>
      )}

      {image && (
        <div className="mt-4 grid gap-4 sm:grid-cols-[200px_1fr] sm:items-center">
          <img
            src={image}
            alt="Seçilen kitap sayfası"
            className="max-h-64 w-full rounded-2xl object-contain ring-1 ring-slate-200 sm:max-h-52"
          />
          <div className="space-y-2">
            <Button size="lg" variant="success" className="w-full" onClick={extract} disabled={extracting}>
              {extracting ? (
                <>
                  <Spinner /> Sayfa okunuyor…
                </>
              ) : (
                "✨ Kelimeleri Çıkar"
              )}
            </Button>
            <Button variant="ghost" className="w-full" onClick={() => setImage(null)} disabled={extracting}>
              Fotoğrafı kaldır
            </Button>
          </div>
        </div>
      )}

      {notice && (
        <p className="mt-4 rounded-2xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800 ring-1 ring-amber-200">
          {notice}
        </p>
      )}

      {rows.length > 0 && (
        <div className="mt-6 space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl bg-indigo-50 p-4 sm:flex-row sm:items-end">
            <div className="flex-1">
              <Field label="Ünite adı" hint="Örn. Unit 3: Games and Hobbies">
                <input
                  className={inputClass}
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder={DEFAULT_UNIT}
                  list="scanner-units"
                />
              </Field>
              <datalist id="scanner-units">
                {units.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
            </div>
            <Button
              variant="secondary"
              onClick={() => setRows((list) => list.map((r) => ({ ...r, selected: !allSelected })))}
            >
              {allSelected ? "Seçimi kaldır" : "Tümünü seç"}
            </Button>
          </div>

          <p className="text-sm text-slate-500">
            Hatalı okunan harfleri düzeltebilirsin. İşaretli olmayan satırlar kaydedilmez.
          </p>

          <ul className="space-y-3">
            {rows.map((row, index) => {
              const duplicate = existing.has(row.english.trim().toLowerCase());
              return (
                <li
                  key={row.key}
                  className={cx(
                    "rounded-2xl p-3 ring-1 transition-colors sm:p-4",
                    row.selected ? "bg-white ring-indigo-200" : "bg-slate-50 opacity-70 ring-slate-200",
                  )}
                >
                  <div className="mb-3 flex items-center gap-3">
                    <label className="flex min-h-11 cursor-pointer items-center gap-3">
                      <input
                        type="checkbox"
                        checked={row.selected}
                        onChange={(e) => updateRow(row.key, { selected: e.target.checked })}
                        className="h-6 w-6 rounded-md accent-indigo-600"
                      />
                      <span className="font-extrabold text-slate-400">#{index + 1}</span>
                    </label>
                    {duplicate && (
                      <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-700">
                        Zaten kayıtlı
                      </span>
                    )}
                    <div className="ml-auto flex items-center gap-2">
                      {row.english && <SpeakButtons text={row.english} size="sm" />}
                      <Button variant="ghost" size="sm" onClick={() => removeRow(row.key)} aria-label="Satırı sil">
                        🗑️
                      </Button>
                    </div>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      className={cx(inputClass, "font-bold")}
                      value={row.english}
                      onChange={(e) => updateRow(row.key, { english: e.target.value })}
                      placeholder="İngilizce"
                      aria-label="İngilizce"
                      lang="en"
                    />
                    <input
                      className={inputClass}
                      value={row.turkish}
                      onChange={(e) => updateRow(row.key, { turkish: e.target.value })}
                      placeholder="Türkçe"
                      aria-label="Türkçe"
                    />
                    <input
                      className={cx(inputClass, "text-sm")}
                      value={row.example_sentence}
                      onChange={(e) => updateRow(row.key, { example_sentence: e.target.value })}
                      placeholder="Örnek cümle (İngilizce)"
                      aria-label="Örnek cümle"
                      lang="en"
                    />
                    <input
                      className={cx(inputClass, "text-sm")}
                      value={row.example_translation}
                      onChange={(e) => updateRow(row.key, { example_translation: e.target.value })}
                      placeholder="Cümlenin Türkçesi"
                      aria-label="Cümlenin Türkçesi"
                    />
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Button variant="secondary" onClick={addRow}>
              ➕ Satır ekle
            </Button>
            <Button size="lg" variant="success" className="flex-1" onClick={save} disabled={saving || toSave.length === 0}>
              {saving ? <Spinner /> : "💾"} Hafızaya Kaydet ({toSave.length})
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
