/**
 * Learner's choice to practise with or without the real-test clock, remembered on this device
 * (SecureStore on native, localStorage on web). Mirrors src/lib/practice-timer-pref.ts.
 */
import * as SecureStore from "expo-secure-store";
import { useCallback, useEffect, useState } from "react";
import { Platform } from "react-native";

const KEY = "ep.practiceTimer";
// kept in memory too, so screens opened later in the same session start with the right value
let cached: boolean | null = null;

async function load(): Promise<boolean> {
  try {
    const v = Platform.OS === "web" ? globalThis.localStorage?.getItem(KEY) : await SecureStore.getItemAsync(KEY);
    return v !== "off";
  } catch {
    return true;
  }
}

async function save(on: boolean): Promise<void> {
  try {
    if (Platform.OS === "web") globalThis.localStorage?.setItem(KEY, on ? "on" : "off");
    else await SecureStore.setItemAsync(KEY, on ? "on" : "off");
  } catch {
    /* not remembered — still works for this screen */
  }
}

export function useTimerPref(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(cached ?? true);
  useEffect(() => {
    if (cached !== null) return;
    void load().then((v) => {
      cached = v;
      setOn(v);
    });
  }, []);
  const set = useCallback((next: boolean) => {
    cached = next;
    setOn(next);
    void save(next);
  }, []);
  return [on, set];
}
