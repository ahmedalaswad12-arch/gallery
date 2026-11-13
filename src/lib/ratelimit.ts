import { prisma } from "./db";

function today() {
  return new Date().toISOString().slice(0, 10);
}

/** يزيد العداد ويرفض إذا تجاوز الحد اليومي (على مستوى الجلسة وعنوان IP معًا) */
export async function consumeAiQuota(kind: "segment" | "generate", keys: string[], limit: number) {
  const day = today();
  for (const key of keys) {
    const row = await prisma.aiUsage.findUnique({ where: { key_kind_day: { key, kind, day } } });
    // حد IP أعلى قليلًا لأن عدة أجهزة قد تشترك في نفس الشبكة
    const cap = key.startsWith("ip:") ? limit * 3 : limit;
    if (row && row.count >= cap) return false;
  }
  for (const key of keys) {
    await prisma.aiUsage.upsert({
      where: { key_kind_day: { key, kind, day } },
      create: { key, kind, day, count: 1 },
      update: { count: { increment: 1 } },
    });
  }
  return true;
}
