"use client";

import { useMemo, useState } from "react";
import { STATUS_LABELS, WORD_STATUSES, type VocabularyWord, type WordStatus } from "@/lib/types";
import type { WordActions } from "./AppShell";
import { BackupPanel } from "./BackupPanel";
import { LearningProgress } from "./LearningProgress";
import { SpeakButtons } from "./SpeakButtons";
import { useToast } from "./Toast";
import { Button, Card, EmptyState, Field, SectionTitle, cx, inputClass } from "./ui";

type SortKey = "newest" | "az" | "mistakes";

export const STATUS_STYLES: Record<WordStatus, string> = {
  new: "bg-slate-100 text-slate-600",
  learning: "bg-indigo-100 text-indigo-700",
  mastered: "bg-emerald-100 text-emerald-700",
};

export function WordPool({
  words,
  actions,
  onAdd,
}: {
  words: VocabularyWord[];
  actions: WordActions;
  onAdd: () => void;
}) {
  const [search, setSearch] = useState("");
  const [unit, setUnit] = useState("");
  const [status, setStatus] = useState<"" | WordStatus>("");
  const [onlyMistakes, setOnlyMistakes] = useState(false);
  const [sort, setSort] = useState<SortKey>("newest");
  const [editing, setEditing] = useState<string | null>(null);

  const units = useMemo(() => [...new Set(words.map((w) => w.unit))].sort(), [words]);

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr-TR");
    const list = words.filter(
      (w) =>
        (!unit || w.unit === unit) &&
        (!status || w.status === status) &&
        (!onlyMistakes || w.mistake_count > 0) &&
        (!q ||
          w.english.toLocaleLowerCase("tr-TR").includes(q) ||
          w.turkish.toLocaleLowerCase("tr-TR").includes(q)),
    );
    if (sort === "az") list.sort((a, b) => a.english.localeCompare(b.english, "en"));
    else if (sort === "mistakes") list.sort((a, b) => b.mistake_count - a.mistake_count);
    else list.sort((a, b) => b.created_at.localeCompare(a.created_at));
    return list;
  }, [words, search, unit, status, onlyMistakes, sort]);

  return (
    <div className="space-y-4">
      <Card>
        <SectionTitle icon="📚" title="Kelime Havuzu" subtitle="Tüm kelimelerin burada. Dinle, düzenle, filtrele." />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input
            className={inputClass}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="🔍 Kelime ara…"
            aria-label="Kelime ara"
          />
          <select className={inputClass} value={unit} onChange={(e) => setUnit(e.target.value)} aria-label="Ünite">
            <option value="">Tüm üniteler</option>
            {units.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
          <select
            className={inputClass}
            value={status}
            onChange={(e) => setStatus(e.target.value as "" | WordStatus)}
            aria-label="Durum"
          >
            <option value="">Tüm durumlar</option>
            {WORD_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
          <select className={inputClass} value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Sırala">
            <option value="newest">En yeni</option>
            <option value="az">A → Z</option>
            <option value="mistakes">En çok hata</option>
          </select>
        </div>
        <label className="mt-3 inline-flex min-h-11 cursor-pointer items-center gap-3 font-semibold text-slate-600">
          <input
            type="checkbox"
            checked={onlyMistakes}
            onChange={(e) => setOnlyMistakes(e.target.checked)}
            className="h-6 w-6 accent-rose-600"
          />
          Sadece hatalı kelimeler
        </label>
      </Card>

      {words.length === 0 ? (
        <EmptyState icon="🌱" title="Henüz kelime yok" text="Kitabının fotoğrafını çekerek ya da elle kelime ekleyerek başla.">
          <Button onClick={onAdd}>📷 Kelime ekle</Button>
        </EmptyState>
      ) : filtered.length === 0 ? (
        <EmptyState icon="🔍" title="Sonuç bulunamadı" text="Filtreleri değiştirmeyi dene." />
      ) : (
        <>
          <p className="px-1 text-sm font-semibold text-slate-500">{filtered.length} kelime gösteriliyor</p>
          <ul className="grid gap-3 md:grid-cols-2">
            {filtered.map((word) =>
              editing === word.id ? (
                <WordEditor key={word.id} word={word} actions={actions} units={units} onClose={() => setEditing(null)} />
              ) : (
                <WordCard key={word.id} word={word} actions={actions} onEdit={() => setEditing(word.id)} />
              ),
            )}
          </ul>
        </>
      )}

      <BackupPanel actions={actions} wordCount={words.length} />
    </div>
  );
}

function WordCard({ word, actions, onEdit }: { word: VocabularyWord; actions: WordActions; onEdit: () => void }) {
  const notify = useToast();

  const remove = async () => {
    if (!window.confirm(`"${word.english}" kelimesi silinsin mi?`)) return;
    if (await actions.deleteWord(word.id)) notify("Kelime silindi.", "info");
  };

  return (
    <li className="flex flex-col gap-3 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="wrap-break-word text-2xl font-extrabold text-slate-800" lang="en">
            {word.english}
          </p>
          <p className="wrap-break-word text-lg text-slate-600">{word.turkish}</p>
        </div>
        <SpeakButtons text={word.english} />
      </div>

      <div className="flex flex-wrap gap-2 text-xs font-bold">
        <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-600">📘 {word.unit}</span>
        {word.status !== "mastered" && (
          <span className={cx("rounded-full px-3 py-1", STATUS_STYLES[word.status])}>{STATUS_LABELS[word.status]}</span>
        )}
        {word.mistake_count > 0 && (
          <span className="rounded-full bg-rose-100 px-3 py-1 text-rose-700">❌ {word.mistake_count} hata</span>
        )}
        <span className="ml-auto">
          <LearningProgress word={word} size="sm" showLabel={false} />
        </span>
      </div>

      {word.example_sentence && (
        <div className="rounded-2xl bg-slate-50 p-3">
          <div className="flex items-start justify-between gap-2">
            <p className="font-semibold text-slate-700" lang="en">
              “{word.example_sentence}”
            </p>
            <SpeakButtons text={word.example_sentence} size="sm" />
          </div>
          {word.example_translation && <p className="mt-1 text-sm text-slate-500">{word.example_translation}</p>}
        </div>
      )}

      <div className="mt-auto flex justify-end gap-2">
        <Button variant="secondary" size="sm" onClick={onEdit}>
          ✏️ Düzenle
        </Button>
        <Button variant="ghost" size="sm" onClick={remove} className="text-rose-600 hover:bg-rose-50">
          🗑️ Sil
        </Button>
      </div>
    </li>
  );
}

function WordEditor({
  word,
  actions,
  units,
  onClose,
}: {
  word: VocabularyWord;
  actions: WordActions;
  units: string[];
  onClose: () => void;
}) {
  const notify = useToast();
  const [form, setForm] = useState({
    english: word.english,
    turkish: word.turkish,
    unit: word.unit,
    example_sentence: word.example_sentence ?? "",
    example_translation: word.example_translation ?? "",
    status: word.status,
  });
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  const save = async () => {
    if (!form.english.trim() || !form.turkish.trim()) return;
    setSaving(true);
    const updated = await actions.updateWord(word.id, {
      ...form,
      example_sentence: form.example_sentence || null,
      example_translation: form.example_translation || null,
    });
    setSaving(false);
    if (updated) {
      notify("Kaydedildi ✅", "success");
      onClose();
    }
  };

  const resetMistakes = async () => {
    const updated = await actions.updateWord(word.id, { mistake_count: 0, consecutive_correct: 0 });
    if (updated) notify("Hata sayacı sıfırlandı.", "info");
  };

  return (
    <li className="space-y-3 rounded-3xl bg-white p-4 shadow-md ring-2 ring-indigo-300">
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label="İngilizce">
          <input className={inputClass} value={form.english} onChange={(e) => set({ english: e.target.value })} lang="en" />
        </Field>
        <Field label="Türkçe">
          <input className={inputClass} value={form.turkish} onChange={(e) => set({ turkish: e.target.value })} />
        </Field>
        <Field label="Ünite">
          <input className={inputClass} value={form.unit} onChange={(e) => set({ unit: e.target.value })} list={`units-${word.id}`} />
          <datalist id={`units-${word.id}`}>
            {units.map((u) => (
              <option key={u} value={u} />
            ))}
          </datalist>
        </Field>
        <Field label="Öğrenme durumu">
          <select className={inputClass} value={form.status} onChange={(e) => set({ status: e.target.value as WordStatus })}>
            {WORD_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Örnek cümle">
        <input
          className={inputClass}
          value={form.example_sentence}
          onChange={(e) => set({ example_sentence: e.target.value })}
          lang="en"
        />
      </Field>
      <Field label="Cümlenin Türkçesi">
        <input
          className={inputClass}
          value={form.example_translation}
          onChange={(e) => set({ example_translation: e.target.value })}
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button variant="success" onClick={save} disabled={saving || !form.english.trim() || !form.turkish.trim()}>
          💾 Kaydet
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Vazgeç
        </Button>
        {word.mistake_count > 0 && (
          <Button variant="ghost" onClick={resetMistakes} className="ml-auto text-rose-600">
            Hata sayacını sıfırla
          </Button>
        )}
      </div>
    </li>
  );
}
