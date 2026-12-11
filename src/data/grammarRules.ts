import type { GrammarTopic } from "@/lib/grammar/types";

export interface RuleTable {
  headers: string[];
  rows: string[][];
}

export interface RuleCard {
  topic: GrammarTopic;
  title: string;
  intro: string;
  tables: Array<{ caption: string; table: RuleTable }>;
  /** Soru dizilim formülleri. */
  formulas: string[];
  tips: string[];
}

/** "Kural Kartı" penceresinde gösterilen 5. sınıf soru dizilim tabloları. */
export const GRAMMAR_RULES: RuleCard[] = [
  {
    topic: "to-be",
    title: "am / is / are",
    intro: "Bir şeyin ne olduğunu, nerede olduğunu, nasıl olduğunu anlatır (olmak).",
    tables: [
      {
        caption: "Olumlu · Olumsuz · Soru",
        table: {
          headers: ["Özne", "Olumlu", "Olumsuz", "Soru"],
          rows: [
            ["I", "I am (I'm)", "I am not (I'm not)", "Am I...?"],
            ["he / she / it", "She is (she's)", "She isn't", "Is she...?"],
            ["you / we / they", "They are (they're)", "They aren't", "Are they...?"],
          ],
        },
      },
      {
        caption: "Kısa cevaplar",
        table: {
          headers: ["Soru", "Evet", "Hayır"],
          rows: [
            ["Are you happy?", "Yes, I am.", "No, I'm not."],
            ["Is he tall?", "Yes, he is.", "No, he isn't."],
            ["Are they at school?", "Yes, they are.", "No, they aren't."],
          ],
        },
      },
    ],
    formulas: ["Am / Is / Are + özne + ...?", "Wh- + am / is / are + özne?  →  Where are you?"],
    tips: [
      "Tekil isimler (Ali, my sister, the cat) he / she / it gibi davranır → is.",
      "Çoğul isimler (my friends, the children) they gibi davranır → are.",
    ],
  },
  {
    topic: "have-got",
    title: "have got / has got",
    intro: "Sahip olduğumuz şeyleri anlatır (bir şeyimin olması).",
    tables: [
      {
        caption: "Olumlu · Olumsuz · Soru",
        table: {
          headers: ["Özne", "Olumlu", "Olumsuz", "Soru"],
          rows: [
            ["I / you / we / they", "I have got ('ve got)", "I haven't got", "Have you got...?"],
            ["he / she / it", "She has got ('s got)", "She hasn't got", "Has she got...?"],
          ],
        },
      },
      {
        caption: "Kısa cevaplar",
        table: {
          headers: ["Soru", "Evet", "Hayır"],
          rows: [
            ["Have you got a pet?", "Yes, I have.", "No, I haven't."],
            ["Has she got a bike?", "Yes, she has.", "No, she hasn't."],
          ],
        },
      },
    ],
    formulas: [
      "Have / Has + özne + got + ...?",
      "How many + çoğul isim + have / has + özne + got?  →  How many cats has Tom got?",
      "What + have / has + özne + got?",
    ],
    tips: ["Ayşe, my brother, the dog → has got.", "Kısa cevapta got kullanılmaz: Yes, I have."],
  },
  {
    topic: "can",
    title: "can / can't",
    intro: "Yetenek (yapabilmek) ve izin (yapabilir miyim?) anlatır.",
    tables: [
      {
        caption: "Tüm öznelerle aynı!",
        table: {
          headers: ["Özne", "Olumlu", "Olumsuz", "Soru"],
          rows: [
            ["I / you / we / they", "I can swim.", "I can't swim.", "Can you swim?"],
            ["he / she / it", "She can swim.", "She can't swim.", "Can she swim?"],
          ],
        },
      },
      {
        caption: "Kısa cevaplar",
        table: {
          headers: ["Soru", "Evet", "Hayır"],
          rows: [
            ["Can you dance?", "Yes, I can.", "No, I can't."],
            ["Can I come in?", "Yes, you can.", "No, you can't."],
          ],
        },
      },
    ],
    formulas: ["Can + özne + yalın fiil + ...?", "Wh- + can + özne + fiil?  →  What can you play?"],
    tips: ["can'den sonra fiil hiç değişmez: can swim (can swims ✗, can swimming ✗).", "can't = cannot"],
  },
  {
    topic: "wh-questions",
    title: "Wh- Soru Kelimeleri",
    intro: "Soru kelimesi her zaman cümlenin en başına gelir.",
    tables: [
      {
        caption: "Hangi soru kelimesi neyi sorar?",
        table: {
          headers: ["Soru kelimesi", "Anlamı", "Örnek"],
          rows: [
            ["What", "Ne?", "What is your name?"],
            ["Where", "Nerede? Nereye?", "Where do you live?"],
            ["Who", "Kim?", "Who is your teacher?"],
            ["When", "Ne zaman?", "When is your birthday?"],
            ["What time", "Saat kaçta?", "What time do you get up?"],
            ["How old", "Kaç yaşında?", "How old are you?"],
            ["How many", "Kaç tane?", "How many books have you got?"],
          ],
        },
      },
    ],
    formulas: [
      "Wh- + am / is / are + özne?",
      "Wh- + do / does + özne + fiil?",
      "Wh- + can + özne + fiil?",
      "How many + isim + have / has + özne + got?",
    ],
    tips: [
      "Cevaba bak: yer varsa Where, saat varsa What time, kişi varsa Who, sayı varsa How many.",
      "Kişiyi soran Who sorusunda Who öznenin yerine geçer: Who can swim?",
    ],
  },
  {
    topic: "like-present",
    title: "like / love / hate & Do / Does",
    intro: "Sevdiğimiz şeyleri ve günlük rutinlerimizi anlatır (geniş zaman).",
    tables: [
      {
        caption: "Olumlu · Olumsuz · Soru",
        table: {
          headers: ["Özne", "Olumlu", "Olumsuz", "Soru"],
          rows: [
            ["I / you / we / they", "I like chess.", "I don't like chess.", "Do you like chess?"],
            ["he / she / it", "She likes chess.", "She doesn't like chess.", "Does she like chess?"],
          ],
        },
      },
      {
        caption: "Kısa cevaplar",
        table: {
          headers: ["Soru", "Evet", "Hayır"],
          rows: [
            ["Do you like fishing?", "Yes, I do.", "No, I don't."],
            ["Does he get up early?", "Yes, he does.", "No, he doesn't."],
          ],
        },
      },
    ],
    formulas: ["Do / Does + özne + yalın fiil + ...?", "What time + do / does + özne + fiil?"],
    tips: [
      "like / love / hate + fiil-ing: I love swimming.",
      "he / she / it ile olumlu cümlede fiil -s alır (likes, goes, watches).",
      "Does / doesn't varsa fiil -s ALMAZ: Does she like...? (likes ✗)",
    ],
  },
];
