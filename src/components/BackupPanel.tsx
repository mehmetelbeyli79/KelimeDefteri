"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { errorMessage } from "@/lib/apiClient";
import type { ImportMode } from "@/lib/types";
import { extractBackupWords } from "@/lib/validation";
import type { WordActions } from "./AppShell";
import { useToast } from "./Toast";
import { Button, Card, SectionTitle, Spinner } from "./ui";

export function BackupPanel({ actions, wordCount }: { actions: WordActions; wordCount: number }) {
  const notify = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{ name: string; data: unknown; count: number } | null>(null);

  const download = async () => {
    setBusy(true);
    try {
      const backup = await actions.exportBackup();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `hafiza-defteri-yedek-${backup.exported_at.slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      notify(`${backup.words.length} kelime yedeklendi 💾`, "success");
    } catch (error) {
      notify("Yedek alınamadı: " + errorMessage(error), "error");
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const data: unknown = JSON.parse(await file.text());
      const list = extractBackupWords(data);
      if (!list) throw new Error("Bu dosya bir Hafıza Defteri yedeği gibi görünmüyor.");
      setPending({ name: file.name, data, count: list.length });
    } catch (error) {
      notify(error instanceof SyntaxError ? "Dosya geçerli bir JSON değil." : errorMessage(error), "error");
    }
  };

  const runImport = async (mode: ImportMode) => {
    if (!pending) return;
    if (mode === "replace" && !window.confirm("Mevcut TÜM kelimeler silinip yedekteki kelimeler yüklenecek. Emin misin?")) {
      return;
    }
    setBusy(true);
    try {
      const count = await actions.importBackup(pending.data, mode);
      notify(`${count} kelime içe aktarıldı ✅`, "success");
      setPending(null);
    } catch (error) {
      notify("İçe aktarılamadı: " + errorMessage(error), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="bg-slate-50">
      <SectionTitle icon="🗄️" title="Yedekleme" subtitle="Kelimelerini ve ilerlemeni JSON dosyası olarak sakla veya geri yükle." />
      <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={onFile} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Button variant="secondary" onClick={download} disabled={busy || wordCount === 0}>
          {busy ? <Spinner /> : "⬇️"} JSON Yedek İndir
        </Button>
        <Button variant="secondary" onClick={() => fileRef.current?.click()} disabled={busy}>
          ⬆️ JSON Yedek Yükle
        </Button>
      </div>

      {pending && (
        <div className="mt-4 rounded-2xl bg-white p-4 ring-1 ring-indigo-200">
          <p className="font-semibold text-slate-700">
            <b>{pending.name}</b> dosyasında {pending.count} kelime var. Nasıl yüklensin?
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <Button onClick={() => runImport("merge")} disabled={busy}>
              ➕ Mevcutlarla birleştir
            </Button>
            <Button variant="danger" onClick={() => runImport("replace")} disabled={busy}>
              ♻️ Hepsini değiştir
            </Button>
            <Button variant="ghost" onClick={() => setPending(null)} disabled={busy}>
              Vazgeç
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
