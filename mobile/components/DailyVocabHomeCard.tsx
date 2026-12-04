import { useCallback, useState } from "react";
import { type Href, useFocusEffect } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { LuxuryPressable } from "./LuxuryPressable";
import { useLuxuryRouter } from "../hooks/useLuxuryRouter";
import { fetchDailyVocab, localDay } from "../lib/api";
import { useI18n } from "../lib/i18n";

/** Fewer words than this due today and the card stays hidden. */
const MIN_WORDS = 3;
export const DAILY_VOCAB_QUESTIONS = 5;

/**
 * Home-screen card: "ทบทวนคำศัพท์วันนี้" — shown while the learner has words they missed in
 * Listen & Type that weren't answered right today. Opens the 5-question review.
 */
export function DailyVocabHomeCard() {
  const { t } = useI18n();
  const { push } = useLuxuryRouter();
  const [due, setDue] = useState<string[]>([]);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      void fetchDailyVocab().then((deck) => {
        if (!alive || !deck) return;
        const today = localDay();
        setDue(deck.words.filter((w) => w.lastOkDay !== today).map((w) => w.word));
      });
      return () => {
        alive = false;
      };
    }, []),
  );

  if (due.length < MIN_WORDS) return null;
  const n = Math.min(DAILY_VOCAB_QUESTIONS, due.length);
  return (
    <LuxuryPressable style={styles.card} sound="tap" scaleTo={0.97} onPress={() => push("/daily-vocab" as Href)}>
      <Text style={styles.emoji}>📚</Text>
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{t(`ทบทวนคำศัพท์วันนี้ ${n} คำ`, `Today's ${n}-word review`)}</Text>
        <Text style={styles.sub} numberOfLines={1}>
          {due.slice(0, n).join(" · ")}
        </Text>
      </View>
      <Text style={styles.chev}>›</Text>
    </LuxuryPressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    borderRadius: 18,
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#A7F3D0",
    marginBottom: 12,
  },
  emoji: { fontSize: 30 },
  title: { fontSize: 17, fontWeight: "900", color: "#064E3B" },
  sub: { fontSize: 12, color: "#047857", marginTop: 3, fontWeight: "700" },
  chev: { fontSize: 26, color: "#064E3B", fontWeight: "900" },
});
