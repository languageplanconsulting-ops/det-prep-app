import type { Href } from "expo-router";
import { StyleSheet, Text } from "react-native";

import { LuxuryPressable } from "../../components/LuxuryPressable";
import { RoundDifficultyPicker } from "../../components/RoundDifficultyPicker";
import { useLuxuryRouter } from "../../hooks/useLuxuryRouter";
import { REALWORD_DIFFICULTIES, REALWORD_MAX_SCORE } from "../../lib/realword-constants";
import { useI18n } from "../../lib/i18n";

export default function RealWordHubScreen() {
  const { t } = useI18n();
  const { push } = useLuxuryRouter();
  return (
    <RoundDifficultyPicker
      title={t("คำจริง / คำลวง", "Real word")}
      subtitle={t("แตะคำจริง · เลี่ยงคำลวง — คิดคะแนนแบบเดียวกับเว็บไซต์", "Tap real words, avoid traps — same scoring as the website.")}
      basePath="/realword"
      difficulties={REALWORD_DIFFICULTIES}
      maxScores={REALWORD_MAX_SCORE}
      header={
        <LuxuryPressable style={styles.levelCard} onPress={() => push("/realword/level-test" as Href)}>
          <Text style={styles.levelEyebrow}>{t("ใหม่ · Adaptive", "New · Adaptive")}</Text>
          <Text style={styles.levelTitle}>{t("🎯 แบบทดสอบวัดระดับคำศัพท์", "🎯 Vocabulary level test")}</Text>
          <Text style={styles.levelSub}>
            {t(
              "เลือกเป้าคะแนน แล้วไล่ระดับ A1 → C2 · รู้เพดานระดับและคะแนนโดยประมาณ · คำที่พลาดเก็บลง Notebook",
              "Pick your desired score, climb A1 → C2, see your level and estimated score. Missed words go to your notebook.",
            )}
          </Text>
          <Text style={styles.levelCta}>{t("เริ่มทดสอบ →", "Start →")}</Text>
        </LuxuryPressable>
      }
    />
  );
}

const styles = StyleSheet.create({
  levelCard: {
    backgroundColor: "#FFFBEB",
    borderRadius: 16,
    borderWidth: 2,
    borderColor: "#111",
    padding: 16,
    marginBottom: 16,
  },
  levelEyebrow: { fontSize: 11, fontWeight: "900", color: "#B45309", letterSpacing: 1 },
  levelTitle: { fontSize: 18, fontWeight: "900", color: "#111827", marginTop: 4 },
  levelSub: { fontSize: 13, lineHeight: 19, color: "#4B5563", marginTop: 6 },
  levelCta: { fontSize: 15, fontWeight: "900", color: "#004AAD", marginTop: 10 },
});
