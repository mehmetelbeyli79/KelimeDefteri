"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import { errorMessage } from "@/lib/apiClient";
import { DEFAULT_UNIT, type VocabularyWord } from "@/lib/types";
import type { WordActions } from "./AppShell";
import { useToast } from "./Toast";
import { Button, Card, Field, SectionTitle, Spinner, inputClass } from "./ui";

export function ManualAddForm({ words, actions }: { words: VocabularyWord[]; actions: WordActions }) {
  const notify = useToast();
  const englishRef = useRef<HTMLInputElement>(null);
  const [english, setEnglish] = useState("");
  const [turkish, setTurkish] = useState("");
  const [unit, setUnit] = useState("");
  const [sentence, setSentence] = useState("");
  const [translation, setTranslation] = useState("");
  const [saving, setSaving] = useState(false);

  const units = useMemo(() => [...new Set(words.map((w) => w.unit))].sort(), [words]);
  const duplicate = useMemo(
    () => english.trim() !== "" && words.some((w) => w.english.toLowerCase() === english.trim().toLowerCase()),
    [english, words],
  );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!english.trim() || !turkish.trim()) return;
    setSaving(true);
    try {
      await actions.addWords([
        {
          english,
          turkish,
          unit: unit.trim() || DEFAULT_UNIT,
          example_sentence: sentence || null,
          example_translation: translation || null,
        },
      ]);
      notify(`"${english.trim()}" eklendi ✅`, "success");
      setEnglish("");
      setTurkish("");
      setSentence("");
      setTranslation("");
      englishRef.current?.focus();
    } catch (error) {
      notify("Eklenemedi: " + errorMessage(error), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <SectionTitle icon="✏️" title="Hızlı Kelime Ekle" subtitle="Tek bir kelimeyi elle ekle. Ünite adı bir sonraki kelime için hatırlanır." />
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="İngilizce *">
          <input
            ref={englishRef}
            className={inputClass}
            value={english}
            onChange={(e) => setEnglish(e.target.value)}
            placeholder="ör. library"
            required
            maxLength={100}
            lang="en"
            autoCapitalize="none"
          />
        </Field>
        <Field label="Türkçe *">
          <input
            className={inputClass}
            value={turkish}
            onChange={(e) => setTurkish(e.target.value)}
            placeholder="ör. kütüphane"
            required
            maxLength={200}
          />
        </Field>
        <Field label="Ünite">
          <input
            className={inputClass}
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            placeholder={DEFAULT_UNIT}
            list="manual-units"
            maxLength={100}
          />
          <datalist id="manual-units">
            {units.map((u) => (
              <option key={u} value={u} />
            ))}
          </datalist>
        </Field>
        <Field label="Örnek cümle (isteğe bağlı)">
          <input
            className={inputClass}
            value={sentence}
            onChange={(e) => setSentence(e.target.value)}
            placeholder="ör. I read books in the library."
            maxLength={500}
            lang="en"
          />
        </Field>
        <Field label="Cümlenin Türkçesi (isteğe bağlı)">
          <input
            className={inputClass}
            value={translation}
            onChange={(e) => setTranslation(e.target.value)}
            placeholder="ör. Kütüphanede kitap okurum."
            maxLength={500}
          />
        </Field>
        <div className="flex flex-col justify-end gap-2">
          {duplicate && <p className="text-sm font-semibold text-amber-600">⚠️ Bu kelime zaten kayıtlı.</p>}
          <Button type="submit" size="lg" disabled={saving || !english.trim() || !turkish.trim()}>
            {saving ? <Spinner /> : "➕"} Kelimeyi Ekle
          </Button>
        </div>
      </form>
    </Card>
  );
}
