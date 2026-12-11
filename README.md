# 📒 Hafıza Defteri

5. sınıf öğrencileri için İngilizce kelime ezberleme, telaffuz ve cümle içinde kullanma uygulaması.
Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · Supabase · Groq / Gemini / Claude Vision

## Özellikler

- **PIN kilidi**: 4 haneli şifre; tüm `/api/*` istekleri `x-app-pin` başlığıyla doğrulanır.
- **Akıllı tarayıcı**: Kitap sayfasının fotoğrafını çek → yapay zeka kelimeleri, anlamlarını ve örnek cümleleri çıkarır → düzenlenebilir önizleme → "Hafızaya Kaydet".
- **Kelime havuzu**: Filtreleme, düzenleme, silme, 1.0x / 0.7x seslendirme, JSON yedek indir/yükle.
- **Bilgi kartları**: 3D çevirme animasyonu.
- **Karışık sınav**: EN→TR, TR→EN, karışık; 4 şıklı veya yazarak. 1 harflik yazım hatalarında puan kırılmaz.
- **Cümle atölyesi**: Boşluk doldurma ve yapay zeka geri bildirimli "Kendi Cümleni Kur".
- **Hata Defteri**: Yanlış yapılan kelimeler; sınavda üst üste 2 doğru → mezun.
- **Cümle & Soru Atölyesi** (MEB 5. sınıf gramer): am/is/are, have got/has got, can/can't, Wh- soruları,
  like/love/hate & Do/Does. Kelime balonlarıyla cümle kurma, düz cümleyi soruya çevirme, akıllı boşluk
  doldurma ve cevaba uygun soru bulma. Yanlışta Türkçe kural ipucu, her an açılabilen **Kural Kartı**,
  80 alıştırmalık hazır banka, Kelime Havuzu'ndaki kelimelerle yapay zeka üretimi ve **Gramer Hata Defteri**
  (üst üste 2 doğru → defterden silinir).

## Öğrenme kuralları

| Olay | Sonuç |
| --- | --- |
| Doğru cevap (sınav, boşluk doldurma) | `consecutive_correct + 1`, bir sonraki tekrar 1 / 3 / 7 / 14 / 30 gün sonra |
| Kartlarda "Biliyorum" | `consecutive_correct + 1` (her kart bir turda bir kez sayılır) |
| Yanlış cevap | `mistake_count + 1`, `consecutive_correct = 0`, durum `learning` |
| Hata Defteri'ndeki kelime sınavda üst üste 2 kez doğru | `mistake_count = 0` (mezun). "Biliyorum" tek başına mezun ettirmez |
| Hata Defteri'nde değilken `consecutive_correct >= 3` | durum `mastered` (🏆 Öğrenildi) |
| Yazarak cevapta 1 harf fark (Levenshtein = 1) veya yalnızca Türkçe karakter farkı | doğru sayılır, "Çok yaklaştın!" uyarısı |

Her kelimenin yanında bu ilerleme noktalarla (●●○) gösterilir.

## Klasör yapısı

```
├── supabase/schema.sql             # Tablo, indeksler, updated_at tetikleyicisi, RLS
├── src/
│   ├── app/
│   │   ├── layout.tsx, page.tsx, globals.css
│   │   └── api/
│   │       ├── status/route.ts         # PIN doğrulama + çalışma modları
│   │       ├── words/route.ts          # GET (filtreli liste), POST (tekli/toplu)
│   │       ├── words/[id]/route.ts     # PATCH (alan veya cevap), DELETE
│   │       ├── words/backup/route.ts   # GET JSON yedek, POST içe aktar (merge/replace)
│   │       ├── extract-words/route.ts  # Kitap sayfası Vision OCR
│   │       ├── generate-grammar/route.ts # Kendi kelimelerinle gramer alıştırması üretimi
│   │       ├── grammar-mistakes/route.ts # Gramer Hata Defteri (GET / POST / DELETE)
│   │       └── check-sentence/route.ts # Cümle değerlendirme
│   ├── components/                 # PinGate, AppShell, Scanner, WordPool, Flashcards, Quiz, ...
│   │   └── grammar/                # GrammarWorkshop, GrammarSession, ExerciseViews, WordBubbles,
│   │                               # RuleCardModal, GrammarMistakeBook
│   ├── data/
│   │   ├── grade5GrammarBank.ts    # 80 hazır 5. sınıf gramer alıştırması
│   │   └── grammarRules.ts         # Kural Kartı tabloları
│   └── lib/
│       ├── supabaseAdmin.ts        # Yalnızca sunucu (service_role)
│       ├── server.ts               # PIN kontrolü, hata yardımcıları
│       ├── ai.ts                   # Groq / Gemini / Claude çağrıları, yedekleme zinciri
│       ├── learning.ts             # Levenshtein, aralıklı tekrar, mezuniyet
│       ├── wordStore.ts            # Supabase (API) veya localStorage deposu
│       ├── grammar/                # Gramer türleri, motor (balon / kontrol / oturum), doğrulama, depo
│       └── types.ts, validation.ts, speech.ts, apiClient.ts, demoWords.ts
```

## Kurulum

```bash
npm install
cp .env.example .env.local   # değerleri doldurun
npm run dev                  # http://localhost:3000
```

### Supabase

1. Supabase'de yeni proje açın.
2. **SQL Editor**'de [`supabase/schema.sql`](supabase/schema.sql) dosyasını çalıştırın (kelime tablosu ve
   Gramer Hata Defteri tablosu). Dosya tekrar çalıştırılabilir; mevcut verileri silmez.
3. **Project Settings → API Keys** sayfasından `Project URL` ve `secret` / `service_role` anahtarını `.env.local` dosyasına yazın.

`SUPABASE_URL` tanımlı değilse uygulama otomatik olarak **yerel modda** (tarayıcı `localStorage`) çalışır ve üstte uyarı gösterir.

### Yapay zeka

`GROQ_API_KEY`, `GEMINI_API_KEY` veya `ANTHROPIC_API_KEY` değerlerinden en az birini girin.
Birden fazlası tanımlıysa sırayla denenir (**Groq → Gemini → Claude**); biri yoğunsa ya da hata verirse
uygulama otomatik olarak bir sonrakine geçer. İlk denenecek sağlayıcı `AI_PROVIDER` ile değiştirilebilir.

- **Groq**: [console.groq.com/keys](https://console.groq.com/keys) adresinden ücretsiz anahtar. Model `GROQ_MODEL`
  ile seçilebilir; boşsa görsel destekli modeller sırayla denenir.
- **Gemini**: [aistudio.google.com](https://aistudio.google.com) adresinden ücretsiz anahtar. Model bulunamazsa
  ya da yoğunsa erişilebilir Flash modelleri otomatik denenir (`GEMINI_MODEL` ile sabitlenebilir).
- **Claude**: `ANTHROPIC_API_KEY` (ücretli), model `ANTHROPIC_MODEL`.

Anahtar yoksa tarama örnek kelimeler döndürür, cümle kontrolü basit kurallarla yapılır.

## Vercel'e yayınlama

1. Projeyi GitHub'a gönderin.
2. Vercel'de **Add New → Project** ile depoyu içe aktarın (framework otomatik algılanır).
3. **Environment Variables** bölümüne `APP_ACCESS_PIN`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` ve en az bir yapay zeka anahtarı (`GROQ_API_KEY` / `GEMINI_API_KEY`) ekleyin.
4. Deploy edin.

> ⚠️ Production ortamında `APP_ACCESS_PIN` tanımlı değilse tüm API istekleri reddedilir.

## Güvenlik notları

- `service_role` anahtarı yalnızca sunucu kodunda (`server-only`) kullanılır; tarayıcıya hiçbir zaman gönderilmez.
- Tabloda RLS açıktır ve politika yoktur; `anon` anahtarıyla erişilemez.
- 4 haneli PIN, aile içi kullanım için basit bir kilittir; güçlü bir kimlik doğrulama yerine geçmez.
