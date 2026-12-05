"use client";

import { useEffect, useState } from "react";

import { getBrowserSupabase } from "@/lib/supabase-browser";

/** Desired score picked on the Real Word level test — used when there's no Mock target yet. */
export const DESIRED_SCORE_KEY = "ep-desired-score";

function storedDesiredScore(): number | null {
  try {
    const n = Number(localStorage.getItem(DESIRED_SCORE_KEY) ?? 0);
    return n > 0 ? Math.round(n) : null;
  } catch {
    return null;
  }
}

/**
 * The learner's target score — the one they set on their latest Mock, else the desired score
 * they picked on the Real Word level test — or null. Lighter than usePracticeHeroStats when
 * that is all you need.
 */
export function useTargetScore(): number | null {
  const [target, setTarget] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    setTarget(storedDesiredScore());
    void (async () => {
      try {
        const supabase = getBrowserSupabase();
        if (!supabase) return;
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return;
        const { data } = await supabase
          .from("mock_fixed_results")
          .select("target_total")
          .eq("user_id", user.id)
          .gt("target_total", 0)
          .order("created_at", { ascending: false })
          .limit(1);
        const t = Number((data?.[0] as { target_total?: number } | undefined)?.target_total ?? 0);
        if (alive && t > 0) setTarget(Math.round(t));
      } catch {
        /* no target */
      }
    })();
    return () => {
      alive = false;
    };
  }, []);
  return target;
}
