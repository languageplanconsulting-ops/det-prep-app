import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";

import { LuxuryPressable } from "../components/LuxuryPressable";
import { DAILY_VOCAB_QUESTIONS } from "../components/DailyVocabHomeCard";
import { useLuxuryRouter } from "../hooks/useLuxuryRouter";
import { fetchDailyVocab, localDay, markDailyVocabCorrect, type DailyVocabWord } from "../lib/api";
import { sfxCorrect, sfxWrong } from "../lib/exam-sfx-mobile";
import { useI18n } from "../lib/i18n";
import { useSpeech } from "../lib/speech";

/** "What does it mean?" (4 Thai choices) or "Spelled right?" (true/false; shows the word or its misspelling). */
type Question = { word: DailyVocabWord; kind: "meaning" | "spelling"; shown: string; choices: string[]; answer: string };

const SPELLED_RIGHT = "สะกดถูก (มีคำนี้จริง)";
const SPELLED_WRONG = "สะกดผิด";

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/**
 * Daily review of the words the learner missed in Listen & Type or the Real Word level test: 5 words (their target
 * score's words first) — the Thai meaning, or true/false "spelled right?". A first-try correct answer counts toward
 * "จำได้แล้ว" (two different days) — same notebook and rule as the website.
 */
export default function DailyVocabScreen() {
  const { t } = useI18n();
  const { back } = useLuxuryRouter();
  const speech = useSpeech();
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [idx, setIdx] = useState(0);
  const [wrong, setWrong] = useState<string[]>([]);
  const [right, setRight] = useState<string | null>(null);
  const [score, setScore] = useState(0);

  useEffect(() => {
    void fetchDailyVocab().then((deck) => {
      if (!deck) return setQuestions([]);
      const today = localDay();
      const picked = deck.words.filter((w) => w.lastOkDay !== today).slice(0, DAILY_VOCAB_QUESTIONS);
      const pool = [...new Set([...deck.words.map((w) => w.th), ...deck.distractors].filter(Boolean))];
      setQuestions(
        picked.map((word, i): Question => {
          // every other word with a stored misspelling becomes a true/false spelling check
          if (word.misspelling && i % 2 === 1) {
            const right = Math.random() < 0.5;
            return {
              word,
              kind: "spelling",
              shown: right ? word.word : word.misspelling,
              choices: [SPELLED_RIGHT, SPELLED_WRONG],
              answer: right ? SPELLED_RIGHT : SPELLED_WRONG,
            };
          }
          return {
            word,
            kind: "meaning",
            shown: word.word,
            choices: shuffle([word.th, ...shuffle(pool.filter((m) => m !== word.th)).slice(0, 3)]),
            answer: word.th,
          };
        }),
      );
    });
  }, []);

  const q = questions?.[idx];
  const finished = questions != null && idx >= questions.length;
  const progress = useMemo(
    () => (questions && questions.length > 0 ? `${Math.min(idx + 1, questions.length)}/${questions.length}` : ""),
    [questions, idx],
  );

  const choose = (choice: string) => {
    if (!q || right) return;
    if (choice === q.answer) {
      sfxCorrect();
      setRight(choice);
      if (wrong.length === 0) {
        setScore((s) => s + 1);
        void markDailyVocabCorrect(q.word.id, localDay());
      }
      setTimeout(
        () => {
          setWrong([]);
          setRight(null);
          setIdx((i) => i + 1);
        },
        q.kind === "spelling" ? 1800 : 900,
      );
    } else if (!wrong.includes(choice)) {
      sfxWrong();
      setWrong((w) => [...w, choice]);
    }
  };

  if (questions == null) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#004AAD" />
      </View>
    );
  }

  if (questions.length === 0 || finished) {
    return (
      <View style={styles.center}>
        <Text style={styles.bigEmoji}>{questions.length === 0 ? "📚" : "🎉"}</Text>
        <Text style={styles.doneTitle}>
          {questions.length === 0
            ? t("วันนี้ทบทวนครบแล้ว", "All reviewed for today")
            : t(`ตอบถูก ${score} จาก ${questions.length} คำ`, `${score} of ${questions.length} right`)}
        </Text>
        <Text style={styles.doneSub}>
          {t(
            "ตอบถูกตั้งแต่ครั้งแรก 2 วัน คำนั้นจะย้ายไปที่ “จำได้แล้ว” · พรุ่งนี้มาทบทวนต่อนะ",
            "Right on the first try on two different days and a word moves to “mastered”. See you tomorrow!",
          )}
        </Text>
        <LuxuryPressable style={styles.doneBtn} onPress={back}>
          <Text style={styles.doneBtnText}>{t("เสร็จแล้ว", "Done")}</Text>
        </LuxuryPressable>
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.label}>
        {t("📚 ทบทวนคำศัพท์วันนี้", "📚 Today's word review")} · {progress}
      </Text>
      <View style={styles.wordBox}>
        <Text style={styles.ask}>
          {q!.kind === "spelling" ? t("คำนี้สะกดถูกไหม?", "Is this spelled right?") : t("คำนี้แปลว่าอะไร?", "What does this word mean?")}
        </Text>
        <Text style={styles.word}>{q!.shown}</Text>
        {q!.kind === "spelling" && (right || wrong.length > 0) ? (
          <Text style={styles.reveal}>
            {t(`ที่ถูกคือ ${q!.word.word} = ${q!.word.th}`, `Correct: ${q!.word.word} (${q!.word.th})`)}
          </Text>
        ) : null}
        <Text style={styles.meta}>
          {t(`ระดับ ${q!.word.cefr} · ควรรู้สำหรับ ${q!.word.score}+`, `${q!.word.cefr} · needed for ${q!.word.score}+`)}
        </Text>
        {q!.kind === "meaning" ? (
          <LuxuryPressable style={styles.speak} onPress={() => void speech.play(q!.word.word)}>
            <Text style={styles.speakText}>🔊 {t("ฟังเสียง", "Listen")}</Text>
          </LuxuryPressable>
        ) : null}
      </View>
      {q!.choices.map((c, i) => {
        const isRight = right === c;
        const isWrong = wrong.includes(c);
        return (
          <LuxuryPressable
            key={`${c}-${i}`}
            disabled={isWrong || !!right}
            onPress={() => choose(c)}
            style={[styles.choice, isRight && styles.choiceRight, isWrong && styles.choiceWrong]}
          >
            <Text style={[styles.choiceText, isWrong && styles.choiceTextWrong]}>
              {isRight ? "✅ " : ""}
              {c}
            </Text>
          </LuxuryPressable>
        );
      })}
      {wrong.length > 0 && !right ? (
        <Text style={styles.encourage}>{t("ยังไม่ใช่ ลองอีกครั้งนะ 💪", "Not quite — try again 💪")}</Text>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F4F6FB" },
  content: { padding: 20, paddingBottom: 48 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28, backgroundColor: "#F4F6FB" },
  label: { fontSize: 12, fontWeight: "900", color: "#004AAD", marginBottom: 12 },
  wordBox: {
    alignItems: "center",
    padding: 24,
    borderRadius: 20,
    backgroundColor: "#EEF2FF",
    borderWidth: 1,
    borderColor: "#E0E7FF",
    marginBottom: 16,
  },
  ask: { fontSize: 11, fontWeight: "800", color: "#818CF8", letterSpacing: 1 },
  word: { fontSize: 34, fontWeight: "900", color: "#111827", marginTop: 6 },
  meta: { fontSize: 12, color: "#6B7280", marginTop: 4 },
  reveal: { fontSize: 14, fontWeight: "800", color: "#047857", marginTop: 6, textAlign: "center" },
  speak: { marginTop: 10, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999, backgroundColor: "#fff" },
  speakText: { fontSize: 13, fontWeight: "800", color: "#4F46E5" },
  choice: {
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#fff",
    marginBottom: 10,
  },
  choiceRight: { borderColor: "#34D399", backgroundColor: "#ECFDF5" },
  choiceWrong: { borderColor: "#FDA4AF", backgroundColor: "#FFF1F2" },
  choiceText: { fontSize: 16, fontWeight: "800", color: "#1F2937" },
  choiceTextWrong: { color: "#FB7185", textDecorationLine: "line-through" },
  encourage: { textAlign: "center", marginTop: 6, color: "#6B7280", fontWeight: "700" },
  bigEmoji: { fontSize: 48 },
  doneTitle: { fontSize: 20, fontWeight: "900", color: "#111827", marginTop: 10, textAlign: "center" },
  doneSub: { fontSize: 14, lineHeight: 21, color: "#4B5563", marginTop: 8, textAlign: "center" },
  doneBtn: { marginTop: 20, paddingHorizontal: 28, paddingVertical: 14, borderRadius: 14, backgroundColor: "#004AAD" },
  doneBtnText: { color: "#FFCC00", fontWeight: "900", fontSize: 16 },
});
