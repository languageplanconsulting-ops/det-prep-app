import Link from "next/link";

import { RealWordLevelTest } from "@/components/realword/RealWordLevelTest";

export const metadata = { title: "Real Word · แบบทดสอบวัดระดับคำศัพท์" };

export default async function RealWordLevelTestPage({
  searchParams,
}: {
  searchParams: Promise<{ target?: string }>;
}) {
  const { target } = await searchParams;
  const t = Math.max(0, Math.min(160, Math.round(Number(target) || 0)));
  return (
    <main className="mx-auto max-w-xl space-y-5 px-4 py-8">
      <Link href="/practice/literacy/real-word" className="text-sm font-semibold text-[#004AAD] hover:underline">
        ← กลับหน้า Real Word
      </Link>
      <div>
        <p className="text-[11px] font-bold uppercase tracking-widest text-amber-700">Real Word · Adaptive</p>
        <h1 className="text-2xl font-black text-slate-900">แบบทดสอบวัดระดับคำศัพท์</h1>
        {t > 0 ? <p className="mt-0.5 text-sm text-slate-600">เป้าของคุณ: {t} คะแนน</p> : null}
      </div>
      <RealWordLevelTest target={t} />
    </main>
  );
}
