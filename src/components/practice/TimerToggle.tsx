"use client";

/** Small on/off pill for the practice clock. */
export function TimerToggle({ on, onChange, className = "" }: { on: boolean; onChange: (on: boolean) => void; className?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
        on ? "border-[#004AAD] bg-[#E7EFFF] text-[#004AAD]" : "border-slate-300 bg-white text-slate-500"
      } ${className}`}
    >
      <span className={`relative h-4 w-7 rounded-full transition ${on ? "bg-[#004AAD]" : "bg-slate-300"}`}>
        <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all ${on ? "left-3.5" : "left-0.5"}`} />
      </span>
      {on ? "⏱ จับเวลาแบบสอบจริง" : "ไม่จับเวลา"}
    </button>
  );
}
