"use client";

import { useState } from "react";

import { getBrowserSupabase } from "@/lib/supabase-browser";

/** Logs out of the current account, then opens login and comes back to this result. */
export function SwitchAccountButton({ loginHref, style }: { loginHref: string; style: React.CSSProperties }) {
  const [busy, setBusy] = useState(false);

  const onClick = async () => {
    setBusy(true);
    try {
      await getBrowserSupabase()?.auth.signOut();
    } finally {
      // Full navigation so the server sees the cleared session cookies.
      window.location.href = loginHref;
    }
  };

  return (
    <button type="button" onClick={() => void onClick()} disabled={busy} style={{ ...style, opacity: busy ? 0.7 : 1 }}>
      {busy ? "กำลังเปลี่ยนบัญชี…" : "เปลี่ยนบัญชี →"}
    </button>
  );
}
