import { StyleSheet, Text, View } from "react-native";

import { LuxuryPressable } from "./LuxuryPressable";
import { useI18n } from "../lib/i18n";

/** Small on/off pill for the practice clock. */
export function TimerToggle({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const { t } = useI18n();
  return (
    <LuxuryPressable
      style={[styles.pill, on ? styles.pillOn : styles.pillOff]}
      sound="tap"
      scaleTo={0.96}
      onPress={() => onChange(!on)}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
    >
      <View style={[styles.track, on ? styles.trackOn : null]}>
        <View style={[styles.knob, on ? styles.knobOn : null]} />
      </View>
      <Text style={[styles.label, on ? styles.labelOn : null]}>
        {on ? t("⏱ จับเวลาแบบสอบจริง", "⏱ Real-test timer") : t("ไม่จับเวลา", "No timer")}
      </Text>
    </LuxuryPressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  pillOn: { borderColor: "#004AAD", backgroundColor: "#E7EFFF" },
  pillOff: { borderColor: "#CBD5E1", backgroundColor: "#fff" },
  track: { width: 28, height: 16, borderRadius: 999, backgroundColor: "#CBD5E1", justifyContent: "center" },
  trackOn: { backgroundColor: "#004AAD" },
  knob: { width: 12, height: 12, borderRadius: 999, backgroundColor: "#fff", marginLeft: 2 },
  knobOn: { marginLeft: 14 },
  label: { fontSize: 12, fontWeight: "800", color: "#6B7280" },
  labelOn: { color: "#004AAD" },
});
