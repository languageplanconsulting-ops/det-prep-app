"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Learner's choice to practise with or without the real-test clock, remembered on this device.
 * Shared by the timed practice tasks (sentence Fill in the Blanks, Interactive Writing, Interactive
 * Reading). The mock test always keeps its clock.
 */
const KEY = "ep.practiceTimer";

function read(): boolean {
  try {
    return window.localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}

export function usePracticeTimerPref(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(true);
  useEffect(() => setOn(read()), []);
  const set = useCallback((next: boolean) => {
    setOn(next);
    try {
      window.localStorage.setItem(KEY, next ? "on" : "off");
    } catch {
      /* private mode: the choice just isn't remembered */
    }
  }, []);
  return [on, set];
}
