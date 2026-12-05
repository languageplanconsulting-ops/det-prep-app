import * as SecureStore from "expo-secure-store";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, View } from "react-native";

import { LuxuryPressable } from "../../components/LuxuryPressable";
import { useLuxuryRouter } from "../../hooks/useLuxuryRouter";
import { fetchRealWordLevelTest, postRealWordLevelTest, type RealWordSavedWord } from "../../lib/api";
import { sfxCorrect, sfxWrong } from "../../lib/exam-sfx-mobile";
import { useI18n } from "../../lib/i18n";
import {
  isRealWordTestAnswerRight,
  levelForTarget,
  REALWORD_LEVEL_SCORE_LABEL,
  REALWORD_TARGET_OPTIONS,
  REALWORD_TEST_LEVELS,
  REALWORD_TEST_PER_LEVEL,
  realWordTestCeiling,
  type RealWordTest,
  type RealWordTestAnswer,
} from "../../lib/realword-level-test";

const TARGET_KEY = "ep.desiredScore";

async function loadTarget(): Promise<number | null> {
  try {
    const v = Platform.OS === "web" ? globalThis.localStorage?.getItem(TARGET_KEY) : await SecureStore.getItemAsync(TARGET_KEY);
    const n = Number(v ?? 0);
    return n > 0 ? n : null;
  } catch {
    return null;
  }
}

async function saveTarget(n: number): Promise<void> {
  try {
    if (Platform.OS === "web") globalThis.localStorage?.setItem(TARGET_KEY, String(n));
    else await SecureStore.setItemAsync(TARGET_KEY, String(n));
  } catch {
    /* only this session remembers it */
  }
}

type Phase = "pick" | "loading" | "error" | "question" | "followup" | "reveal" | "levelup" | "result";

/**
 * Real Word level test — same rules and word bank as the website: pick a desired score, then
 * from A1 up, 5 words per level; all 5 right → next level, the first wrong answer ends it.
 * The result shows the ceiling level, the DET score it means, and the missed words the server
 * saved to "คำศัพท์ที่ต้องรู้" for the daily review.
 */
export default function RealWordLevelTestScreen() {
  const { t } = useI18n();
  const { back } = useLuxuryRouter();
  const [target, setTarget] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase>("pick");
  const [test, setTest] = useState<RealWordTest | null>(null);
  const [levelIdx, setLevelIdx] = useState(0);
  const [itemIdx, setItemIdx] = useState(0);
  const [answers, setAnswers] = useState<RealWordTestAnswer[]>([]);
  const [saved, setSaved] = useState<{ entries: RealWordSavedWord[]; saved: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    void loadTarget().then((n) => {
      if (n) setTarget(REALWORD_TARGET_OPTIONS.find((o) => o.level === levelForTarget(n))?.score ?? null);
    });
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const start = useCallback(async () => {
    setPhase("loading");
    setLevelIdx(0);
    setItemIdx(0);
    setAnswers([]);
    setSaved(null);
    const got = await fetchRealWordLevelTest();
    if (!got) return setPhase("error");
    setTest(got);
    setPhase("question");
  }, []);

  const level = REALWORD_TEST_LEVELS[levelIdx]!;
  const item = test?.[level]?.[itemIdx];
  const last = answers[answers.length - 1];

  const finish = (all: RealWordTestAnswer[]) => {
    setPhase("result");
    void postRealWordLevelTest(target ?? 0, all).then((r) => setSaved(r ?? { entries: [], saved: false }));
  };

  const advance = (all: RealWordTestAnswer[]) => {
    if (!test) return;
    if (itemIdx + 1 < test[level].length) {
      setItemIdx(itemIdx + 1);
      setPhase("question");
      return;
    }
    if (levelIdx + 1 >= REALWORD_TEST_LEVELS.length) return finish(all);
    setPhase("levelup");
    timer.current = setTimeout(() => {
      setLevelIdx(levelIdx + 1);
      setItemIdx(0);
      setPhase("question");
    }, 1400);
  };

  const answer = (saidReal: boolean) => {
    if (!item || phase !== "question") return;
    const a: RealWordTestAnswer = { level: item.level, word: item.word, kind: item.kind, saidReal };
    const all = [...answers, a];
    setAnswers(all);
    if (!isRealWordTestAnswerRight(a)) {
      sfxWrong();
      return setPhase("reveal");
    }
    sfxCorrect();
    if (item.kind === "real") {
      setPhase("reveal");
      timer.current = setTimeout(() => advance(all), 1100);
    } else {
      setPhase("followup");
    }
  };

  const followUp = (pick: "misspelled" | "nonword") => {
    if (!item || phase !== "followup") return;
    setAnswers(answers.map((a, i) => (i === answers.length - 1 ? { ...a, followUp: pick } : a)));
    if ((pick === "misspelled") === (item.kind === "misspelled")) sfxCorrect();
    else sfxWrong();
    setPhase("reveal");
  };

  // ---------------------------------------------------------------- pick a desired score
  if (phase === "pick") {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <Text style={styles.title}>{t("🎯 แบบทดสอบวัดระดับคำศัพท์", "🎯 Vocabulary level test")}</Text>
        <Text style={styles.sub}>
          {t(
            "เริ่มจาก A1 ไล่ขึ้นไปถึง C2 · ตอบถูก 5 คำติดกันขึ้นระดับถัดไป · ตอบผิดเมื่อไหร่ ระบบบอกเพดานระดับและคะแนนโดยประมาณ แล้วเก็บคำที่พลาดลง Notebook",
            "From A1 up to C2 · 5 right in a row moves you up · one miss ends it and shows your level and estimated score. Missed words go to your notebook.",
          )}
        </Text>
        <Text style={styles.label}>{t("เป้าคะแนนที่อยากได้", "Your desired score")}</Text>
        <View style={styles.targetGrid}>
          {REALWORD_TARGET_OPTIONS.map((o) => {
            const on = target === o.score;
            return (
              <LuxuryPressable
                key={o.level}
                style={[styles.targetBtn, on && styles.targetBtnOn]}
                onPress={() => {
                  setTarget(o.score);
                  void saveTarget(o.score);
                }}
              >
                <Text style={[styles.targetScore, on && styles.targetScoreOn]}>{o.label}</Text>
                <Text style={[styles.targetLevel, on && styles.targetLevelOn]}>{t(`ระดับ ${o.level}`, `Level ${o.level}`)}</Text>
              </LuxuryPressable>
            );
          })}
        </View>
        <LuxuryPressable style={[styles.primary, !target && styles.primaryOff]} disabled={!target} onPress={() => void start()}>
          <Text style={styles.primaryText}>
            {target ? t("เริ่มทดสอบ →", "Start →") : t("เลือกเป้าคะแนนก่อน", "Pick a score first")}
          </Text>
        </LuxuryPressable>
        <Text style={styles.credit}>
          CEFR-J Wordlist (Tono Lab, TUFS) · Octanove Vocabulary Profile C1/C2 (CC BY-SA 4.0)
        </Text>
      </ScrollView>
    );
  }

  if (phase === "loading") {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#004AAD" />
      </View>
    );
  }

  if (phase === "error" || !test) {
    return (
      <View style={styles.center}>
        <Text style={styles.doneTitle}>{t("โหลดแบบทดสอบไม่สำเร็จ", "Couldn't load the test")}</Text>
        <LuxuryPressable style={styles.primary} onPress={() => void start()}>
          <Text style={styles.primaryText}>{t("ลองอีกครั้ง", "Try again")}</Text>
        </LuxuryPressable>
      </View>
    );
  }

  // ---------------------------------------------------------------- result
  if (phase === "result") {
    const ceiling = realWordTestCeiling(answers);
    const need = levelForTarget(target ?? 0);
    const gap = REALWORD_TEST_LEVELS.indexOf(need) - (ceiling ? REALWORD_TEST_LEVELS.indexOf(ceiling) : -1);
    const missed = answers.filter((a) => !isRealWordTestAnswerRight(a));
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View style={styles.resultBox}>
          <Text style={styles.resultEyebrow}>{t("ระดับคำศัพท์ของคุณ", "Your vocabulary level")}</Text>
          <Text style={styles.resultLevel}>{ceiling ?? "—"}</Text>
          <Text style={styles.resultScore}>
            {ceiling
              ? t(`คะแนน DET โดยประมาณ ${REALWORD_LEVEL_SCORE_LABEL[ceiling]}`, `Estimated DET ${REALWORD_LEVEL_SCORE_LABEL[ceiling]}`)
              : t("ยังไม่ผ่านระดับ A1 (ต่ำกว่า 60)", "A1 not cleared yet (below 60)")}
          </Text>
          {target ? (
            <Text style={styles.resultGap}>
              {gap <= 0
                ? t(`🎉 ถึงเป้า ${target} แล้ว!`, `🎉 You're at your ${target} target!`)
                : t(`เป้า ${target} ต้องรู้คำระดับ ${need} · อีก ${gap} ระดับ`, `${target} needs ${need} words · ${gap} level(s) to go`)}
            </Text>
          ) : null}
        </View>
        {missed.map((a) => (
          <Text key={a.word} style={styles.missed}>
            ✗ <Text style={styles.bold}>{a.word}</Text> ·{" "}
            {a.kind === "real" ? t("เป็นคำจริง", "is real") : a.kind === "misspelled" ? t("สะกดผิด", "misspelled") : t("ไม่มีคำนี้", "not a word")} ({a.level})
          </Text>
        ))}
        {saved && saved.entries.length > 0 ? (
          <View style={styles.savedBox}>
            <Text style={styles.savedTitle}>
              {saved.saved ? t("📒 บันทึกลง “คำศัพท์ที่ต้องรู้” แล้ว", "📒 Saved to “Words to know”") : t("คำที่ควรจำ", "Words to remember")}
            </Text>
            {saved.entries.map((e) => (
              <Text key={e.id} style={styles.savedWord}>
                <Text style={styles.bold}>{e.titleEn}</Text> = {e.titleTh}
              </Text>
            ))}
            <Text style={styles.savedNote}>{t("จะมีทบทวนสั้นๆ ทุกวันที่หน้าแรก", "You'll review them daily on the home tab")}</Text>
          </View>
        ) : null}
        <LuxuryPressable style={styles.primary} onPress={() => void start()}>
          <Text style={styles.primaryText}>{t("ทำอีกครั้ง (สุ่มคำใหม่)", "Try again (new words)")}</Text>
        </LuxuryPressable>
        <LuxuryPressable style={styles.secondary} onPress={back}>
          <Text style={styles.secondaryText}>{t("กลับ", "Back")}</Text>
        </LuxuryPressable>
      </ScrollView>
    );
  }

  // ---------------------------------------------------------------- the test
  const wrongNow = phase === "reveal" && last != null && !isRealWordTestAnswerRight(last);
  const followUpRight =
    phase === "reveal" && item && last?.followUp ? (last.followUp === "misspelled") === (item.kind === "misspelled") : null;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.ladder}>
        {REALWORD_TEST_LEVELS.map((lv, i) => (
          <View key={lv} style={[styles.rung, i < levelIdx && styles.rungDone, i === levelIdx && styles.rungNow]}>
            <Text style={[styles.rungText, i < levelIdx && styles.rungTextDone, i === levelIdx && styles.rungTextNow]}>{lv}</Text>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        {phase === "levelup" ? (
          <>
            <Text style={styles.bigEmoji}>🎉</Text>
            <Text style={styles.doneTitle}>{t(`ผ่านระดับ ${level} แล้ว!`, `${level} cleared!`)}</Text>
          </>
        ) : item ? (
          <>
            <Text style={styles.eyebrow}>
              {t(`ระดับ ${level} · คำที่ ${itemIdx + 1}/${test[level].length}`, `${level} · word ${itemIdx + 1}/${test[level].length}`)}
            </Text>
            <Text style={styles.ask}>{t("คำนี้มีอยู่จริงในภาษาอังกฤษไหม?", "Is this a real English word?")}</Text>
            <Text style={[styles.word, wrongNow && styles.wordWrong, (phase === "followup" || (phase === "reveal" && !wrongNow)) && styles.wordRight]}>
              {item.word}
            </Text>

            {phase === "question" ? (
              <View style={styles.row}>
                <LuxuryPressable style={[styles.choice, styles.choiceYes]} onPress={() => answer(true)}>
                  <Text style={styles.choiceYesText}>{t("✅ มีคำนี้จริง", "✅ Real")}</Text>
                </LuxuryPressable>
                <LuxuryPressable style={[styles.choice, styles.choiceNo]} onPress={() => answer(false)}>
                  <Text style={styles.choiceNoText}>{t("❌ ไม่มีคำนี้", "❌ Not a word")}</Text>
                </LuxuryPressable>
              </View>
            ) : null}

            {phase === "followup" ? (
              <>
                <Text style={styles.okText}>{t("ถูกต้อง! แล้วมันคือแบบไหน?", "Right! Which kind is it?")}</Text>
                <View style={styles.row}>
                  <LuxuryPressable style={styles.choice} onPress={() => followUp("misspelled")}>
                    <Text style={styles.choiceText}>{t("✏️ สะกดผิด", "✏️ Misspelled")}</Text>
                  </LuxuryPressable>
                  <LuxuryPressable style={styles.choice} onPress={() => followUp("nonword")}>
                    <Text style={styles.choiceText}>{t("🚫 ไม่มีคำนี้เลย", "🚫 Doesn't exist")}</Text>
                  </LuxuryPressable>
                </View>
              </>
            ) : null}

            {phase === "reveal" && last ? (
              !wrongNow && item.kind === "real" ? (
                <Text style={styles.okText}>
                  ✅ {item.word} = {item.th}
                </Text>
              ) : (
                <>
                  {wrongNow ? <Text style={styles.badText}>{t("ยังไม่ใช่นะ", "Not quite")}</Text> : null}
                  {followUpRight != null ? (
                    <Text style={followUpRight ? styles.okText : styles.warnText}>
                      {followUpRight ? t("✅ แยกถูกด้วย!", "✅ Spot on!") : t("เกือบแล้ว —", "Almost —")}{" "}
                      {item.kind === "misspelled" ? t("คำจริงที่สะกดผิด", "a misspelled real word") : t("ไม่มีคำนี้เลย", "not a word at all")}
                    </Text>
                  ) : null}
                  <Text style={styles.explain}>
                    {item.kind === "real"
                      ? t(`${item.word} เป็นคำจริง แปลว่า ${item.th}`, `${item.word} is real: ${item.th}`)
                      : item.kind === "misspelled"
                        ? t(`สะกดที่ถูกคือ ${item.correct} = ${item.th}`, `Correct spelling: ${item.correct} (${item.th})`)
                        : t("ไม่มีคำนี้ในภาษาอังกฤษ — แต่งขึ้นให้ดูเหมือนคำจริง", "Not an English word — made up to look real")}
                  </Text>
                  <LuxuryPressable style={styles.primary} onPress={() => (wrongNow ? finish(answers) : advance(answers))}>
                    <Text style={styles.primaryText}>{wrongNow ? t("ดูผลระดับของฉัน →", "See my level →") : t("คำต่อไป →", "Next →")}</Text>
                  </LuxuryPressable>
                </>
              )
            ) : null}
          </>
        ) : null}
      </View>
      <Text style={styles.rule}>
        {t(
          `ตอบถูกครบ ${REALWORD_TEST_PER_LEVEL} คำติดกัน = ผ่านระดับ · ตอบผิดเมื่อไหร่แบบทดสอบจบ`,
          `${REALWORD_TEST_PER_LEVEL} right in a row clears a level · one miss ends the test`,
        )}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F4F6FB" },
  content: { padding: 20, paddingBottom: 48 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28, backgroundColor: "#F4F6FB" },
  title: { fontSize: 22, fontWeight: "900", color: "#111827" },
  sub: { fontSize: 14, lineHeight: 21, color: "#4B5563", marginTop: 8 },
  label: { fontSize: 14, fontWeight: "900", color: "#111827", marginTop: 20, marginBottom: 10 },
  targetGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  targetBtn: {
    width: "31%",
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#fff",
    alignItems: "center",
  },
  targetBtnOn: { backgroundColor: "#004AAD", borderColor: "#004AAD" },
  targetScore: { fontSize: 16, fontWeight: "900", color: "#111827" },
  targetScoreOn: { color: "#FFCC00" },
  targetLevel: { fontSize: 11, fontWeight: "700", color: "#6B7280", marginTop: 2 },
  targetLevelOn: { color: "#E0E7FF" },
  primary: { marginTop: 18, paddingVertical: 15, borderRadius: 14, backgroundColor: "#004AAD", alignItems: "center" },
  primaryOff: { backgroundColor: "#CBD5E1" },
  primaryText: { color: "#FFCC00", fontWeight: "900", fontSize: 16 },
  secondary: { marginTop: 10, paddingVertical: 13, borderRadius: 14, backgroundColor: "#fff", alignItems: "center", borderWidth: 1, borderColor: "#E5E7EB" },
  secondaryText: { color: "#374151", fontWeight: "800", fontSize: 15 },
  credit: { fontSize: 10, color: "#9CA3AF", textAlign: "center", marginTop: 14 },
  ladder: { flexDirection: "row", gap: 6, marginBottom: 14 },
  rung: { flex: 1, paddingVertical: 8, borderRadius: 10, backgroundColor: "#fff", borderWidth: 1, borderColor: "#E5E7EB", alignItems: "center" },
  rungDone: { backgroundColor: "#ECFDF5", borderColor: "#A7F3D0" },
  rungNow: { backgroundColor: "#004AAD", borderColor: "#004AAD" },
  rungText: { fontSize: 12, fontWeight: "900", color: "#9CA3AF" },
  rungTextDone: { color: "#047857" },
  rungTextNow: { color: "#FFCC00" },
  card: { padding: 22, borderRadius: 22, backgroundColor: "#FFFBEB", borderWidth: 1, borderColor: "#FDE68A", alignItems: "center" },
  eyebrow: { fontSize: 11, fontWeight: "800", color: "#B45309", letterSpacing: 1 },
  ask: { fontSize: 14, fontWeight: "800", color: "#374151", marginTop: 4 },
  word: { fontSize: 38, fontWeight: "900", color: "#111827", marginTop: 18, marginBottom: 6, textAlign: "center" },
  wordWrong: { color: "#E11D48" },
  wordRight: { color: "#047857" },
  row: { flexDirection: "row", gap: 10, marginTop: 16, alignSelf: "stretch" },
  choice: { flex: 1, paddingVertical: 16, borderRadius: 16, borderWidth: 1, borderColor: "#E5E7EB", backgroundColor: "#fff", alignItems: "center" },
  choiceYes: { borderWidth: 2, borderColor: "#6EE7B7" },
  choiceNo: { borderWidth: 2, borderColor: "#FDA4AF" },
  choiceYesText: { fontSize: 15, fontWeight: "900", color: "#047857" },
  choiceNoText: { fontSize: 15, fontWeight: "900", color: "#BE123C" },
  choiceText: { fontSize: 14, fontWeight: "800", color: "#1F2937" },
  okText: { fontSize: 14, fontWeight: "800", color: "#047857", marginTop: 12, textAlign: "center" },
  warnText: { fontSize: 14, fontWeight: "800", color: "#B45309", marginTop: 10, textAlign: "center" },
  badText: { fontSize: 16, fontWeight: "900", color: "#E11D48", marginTop: 10 },
  explain: {
    alignSelf: "stretch",
    fontSize: 14,
    lineHeight: 21,
    color: "#374151",
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 12,
    marginTop: 10,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  rule: { fontSize: 12, color: "#6B7280", textAlign: "center", marginTop: 14 },
  bigEmoji: { fontSize: 48 },
  doneTitle: { fontSize: 20, fontWeight: "900", color: "#111827", marginTop: 10, textAlign: "center" },
  resultBox: { padding: 24, borderRadius: 22, backgroundColor: "#004AAD", alignItems: "center", marginBottom: 14 },
  resultEyebrow: { fontSize: 11, fontWeight: "800", color: "#FFCC00", letterSpacing: 1 },
  resultLevel: { fontSize: 56, fontWeight: "900", color: "#fff", marginTop: 4 },
  resultScore: { fontSize: 16, fontWeight: "800", color: "#fff", marginTop: 4, textAlign: "center" },
  resultGap: { fontSize: 13, color: "#E0E7FF", marginTop: 10, textAlign: "center" },
  missed: { fontSize: 14, color: "#374151", marginBottom: 4 },
  bold: { fontWeight: "900" },
  savedBox: { marginTop: 12, padding: 14, borderRadius: 14, backgroundColor: "#ECFDF5", borderWidth: 1, borderColor: "#A7F3D0" },
  savedTitle: { fontSize: 14, fontWeight: "900", color: "#065F46", marginBottom: 4 },
  savedWord: { fontSize: 14, color: "#065F46", marginTop: 2 },
  savedNote: { fontSize: 12, color: "#047857", marginTop: 6 },
});
