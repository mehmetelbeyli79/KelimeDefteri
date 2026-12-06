import type { ExtractedWord } from "./types";
import { cleanText, sanitizeExtractedWord } from "./validation";

/**
 * Başka bir yapay zeka uygulamasına (ChatGPT, Gemini, Claude…) fotoğrafla birlikte verilecek hazır komut.
 * Çıktısı doğrudan "Metin Yapıştır" kutusuna yapıştırılabilir.
 */
export const EXTERNAL_AI_PROMPT = `Bu fotoğraf(lar) 5. sınıf İngilizce ders kitabından. Sayfadaki İngilizce kelimeleri ve kısa kalıpları bul.

Her kelime için TEK SATIR yaz, tam olarak şu biçimde:
english | türkçe anlamı | basit İngilizce örnek cümle | cümlenin Türkçesi

Kurallar:
- Sadece bu satırları yaz; başlık, numara, açıklama veya tablo ekleme.
- Sayfada Türkçe anlam yazıyorsa onu kullan, yoksa 5. sınıf seviyesinde en yaygın anlamı yaz.
- Örnek cümle en fazla 10 kelime olsun, basit olsun ve kelimeyi içersin.
- Sayfada ünite adı görünüyorsa en üste "Ünite: ..." diye bir satır yaz.

Örnek çıktı:
Ünite: Unit 3: Games and Hobbies
chess | satranç | My brother plays chess every weekend. | Ağabeyim her hafta sonu satranç oynar.
hide and seek | saklambaç | We play hide and seek in the garden. | Bahçede saklambaç oynarız.`;

export interface ParsedImport {
  words: ExtractedWord[];
  unit: string | null;
  /** Anlaşılamayan satırlar (kullanıcıya gösterilir). */
  skipped: string[];
}

const HEADER_CELL = /^(english|ingilizce|i̇ngilizce|kelime|word|türkçe|turkish|anlam)$/i;
const UNIT_LINE = /^(?:#+\s*)?(?:ünite|unite|unit)\s*(?:\d|:)/i;

function splitLine(line: string): string[] {
  // Markdown tablo satırı: | a | b |
  const stripped = line.replace(/^\|/, "").replace(/\|$/, "");
  if (stripped.includes("|")) return stripped.split("|");
  if (line.includes("\t")) return line.split("\t");
  if (line.includes(";")) return line.split(";");
  // İki sütunlu basit listeler: "apple - elma", "apple = elma", "apple: elma"
  const pair = /^(.+?)\s+(?:[-–—=]|:)\s+(.+)$/.exec(line) ?? /^([^:]+):\s*(.+)$/.exec(line);
  return pair ? [pair[1], pair[2]] : [line];
}

function fromJson(text: string): ParsedImport | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  const container = parsed as { words?: unknown; unit?: unknown };
  const list = Array.isArray(parsed) ? parsed : Array.isArray(container?.words) ? container.words : null;
  if (!list) return null;
  const words: ExtractedWord[] = [];
  const skipped: string[] = [];
  for (const item of list) {
    const word = sanitizeExtractedWord(item);
    if (word) words.push(word);
    else skipped.push(JSON.stringify(item).slice(0, 80));
  }
  const unit = Array.isArray(parsed) ? "" : cleanText(container.unit, 100);
  return { words, unit: unit || null, skipped };
}

/** Yapıştırılan metni (satır satır, Excel/tablo, JSON) kelime listesine çevirir. */
export function parseWordText(input: string): ParsedImport {
  const text = input.replace(/```[a-z]*\n?/gi, "").trim();
  if (/^[[{]/.test(text)) {
    const json = fromJson(text);
    if (json) return dedupe(json);
  }

  const words: ExtractedWord[] = [];
  const skipped: string[] = [];
  let unit: string | null = null;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine
      .trim()
      .replace(/^(?:[-*•]|\d+[.)])\s+/, "")
      .replace(/\*\*/g, "")
      .trim();
    if (!line) continue;
    // Markdown tablo ayırıcısı: |---|---|
    if (/^\|?\s*:?-{2,}/.test(line)) continue;

    const cells = splitLine(line).map((c) => c.trim());

    if (cells.length === 1 || (UNIT_LINE.test(line) && !line.includes("|") && !line.includes("\t"))) {
      if (UNIT_LINE.test(line)) {
        const name = line.replace(/^#+\s*/, "").replace(/^(?:ünite|unite)\s*:?\s*/i, "").trim();
        if (name) unit = cleanText(name, 100);
        continue;
      }
      skipped.push(line);
      continue;
    }
    if (HEADER_CELL.test(cells[0]) && HEADER_CELL.test(cells[1] ?? "")) continue;

    const word = sanitizeExtractedWord({
      english: cells[0],
      turkish: cells[1],
      example_sentence: cells[2],
      example_translation: cells[3],
    });
    if (word) words.push(word);
    else skipped.push(line);
  }

  return dedupe({ words, unit, skipped });
}

function dedupe(result: ParsedImport): ParsedImport {
  const seen = new Set<string>();
  const words = result.words.filter((w) => {
    const key = w.english.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { ...result, words };
}
