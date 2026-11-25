import { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { fetchDictationHabits, type DictationHabitsResult } from "../lib/api";
import {
  classifyDictationMistakes,
  groupDictationMistakes,
  type DictationMistake,
} from "../lib/dictation-mistakes";
import { useI18n } from "../lib/i18n";

/** Below this many analysed answers a "habit" is just noise (same as the website). */
const MIN_ANSWERS = 5;

function Pair({ m }: { m: Pick<DictationMistake, "expected" | "typed"> }) {
  const { t } = useI18n();
  return (
    <Text style={styles.pair}>
      <Text style={styles.expected}>{m.expected || t("(ไม่มี)", "(none)")}</Text>
      <Text style={styles.arrow}> → </Text>
      <Text style={m.typed ? styles.typed : styles.notTyped}>{m.typed || t("(ไม่ได้พิมพ์)", "(not typed)")}</Text>
      {"   "}
    </Text>
  );
}

/** This answer's mistakes, grouped by kind (missing -ed, comma, spelling, …). */
export function DictationMistakeGroups({ expected, typed }: { expected: string; typed: string }) {
  const { t, lang } = useI18n();
  const groups = useMemo(
    () => groupDictationMistakes(classifyDictationMistakes(expected, typed)),
    [expected, typed],
  );
  if (groups.length === 0) return null;
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>
        {t(`🔎 พลาดแบบไหนบ้าง (${total} จุด)`, `🔎 What went wrong (${total})`)}
      </Text>
      {groups.map((g, idx) => (
        <View key={g.category} style={styles.group}>
          <View style={[styles.chip, !g.info.habit && styles.chipMuted]}>
            <Text style={[styles.chipText, !g.info.habit && styles.chipTextMuted]}>
              {(lang === "th" ? g.info.labelTh : g.info.labelEn) + ` ×${g.items.length}`}
            </Text>
          </View>
          <Text style={styles.pairs}>
            {g.items.slice(0, 4).map((m, i) => (
              <Pair key={i} m={m} />
            ))}
          </Text>
          {g.info.habit && idx < 2 ? (
            <Text style={styles.tip}>💡 {lang === "th" ? g.info.tipTh : g.info.tipEn}</Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

/**
 * The learner's top recurring mistakes across recent practice + mock answers.
 * `after` resolves once the answer just submitted has been saved.
 */
export function DictationHabitsCard({ after }: { after?: Promise<unknown> }) {
  const { t, lang } = useI18n();
  const [data, setData] = useState<DictationHabitsResult | null | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    void (async () => {
      await (after ?? Promise.resolve()).catch(() => undefined);
      const res = await fetchDictationHabits();
      if (alive) setData(res);
    })();
    return () => {
      alive = false;
    };
  }, [after]);

  if (data === null) return null; // failed — the per-answer card above still helps
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{t("📈 นิสัยที่พลาดบ่อยของคุณ", "📈 Your most frequent mistakes")}</Text>
      {data === undefined ? (
        <Text style={styles.muted}>{t("กำลังวิเคราะห์…", "Analysing…")}</Text>
      ) : data.answersAnalysed < MIN_ANSWERS ? (
        <Text style={styles.muted}>
          {t(
            `ทำ dictation อีก ${MIN_ANSWERS - data.answersAnalysed} ข้อ ระบบจะสรุปให้ว่าคุณพลาดแบบไหนบ่อยที่สุด`,
            `Do ${MIN_ANSWERS - data.answersAnalysed} more dictation answers to see your most frequent mistakes.`,
          )}
        </Text>
      ) : data.habits.length === 0 ? (
        <Text style={styles.muted}>
          {t(
            `จาก ${data.answersAnalysed} ข้อล่าสุด ยังไม่เจอจุดที่พลาดซ้ำ ๆ — เก่งมาก! 🎉`,
            `No repeated mistakes in your last ${data.answersAnalysed} answers — great work! 🎉`,
          )}
        </Text>
      ) : (
        <>
          <Text style={styles.muted}>
            {t(`จาก ${data.answersAnalysed} ข้อล่าสุด (ฝึก + mock)`, `From your last ${data.answersAnalysed} answers (practice + mock)`)}
          </Text>
          {data.habits.map((h, i) => (
            <View key={h.category} style={styles.habit}>
              <Text style={styles.habitTitle}>
                {`${i + 1}. ${lang === "th" ? h.labelTh : h.labelEn}`}
                <Text style={styles.habitCount}>
                  {t(` · ${h.answers} จาก ${data.answersAnalysed} ข้อ`, ` · ${h.answers} of ${data.answersAnalysed}`)}
                </Text>
              </Text>
              <Text style={styles.pairs}>
                {h.examples.map((ex, j) => (
                  <Pair key={j} m={ex} />
                ))}
              </Text>
              <Text style={styles.tip}>💡 {lang === "th" ? h.tipTh : h.tipEn}</Text>
            </View>
          ))}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 16,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#fff",
  },
  cardTitle: { fontSize: 13, fontWeight: "900", color: "#374151", marginBottom: 8 },
  group: { marginTop: 8 },
  chip: {
    alignSelf: "flex-start",
    borderRadius: 999,
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  chipMuted: { backgroundColor: "#F3F4F6" },
  chipText: { fontSize: 12, fontWeight: "800", color: "#78350F" },
  chipTextMuted: { color: "#4B5563" },
  pairs: { marginTop: 4, fontSize: 14, lineHeight: 21 },
  pair: { fontSize: 14 },
  expected: { color: "#047857", fontWeight: "700" },
  arrow: { color: "#9CA3AF" },
  typed: { color: "#E11D48", textDecorationLine: "line-through" },
  notTyped: { color: "#E11D48" },
  tip: { marginTop: 4, fontSize: 12, lineHeight: 18, color: "#6B7280" },
  muted: { fontSize: 13, lineHeight: 19, color: "#6B7280" },
  habit: { marginTop: 10 },
  habitTitle: { fontSize: 14, fontWeight: "800", color: "#111827" },
  habitCount: { fontWeight: "400", color: "#6B7280" },
});
