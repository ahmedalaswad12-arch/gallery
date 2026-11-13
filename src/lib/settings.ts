import { prisma } from "./db";

export type SiteSettings = {
  wastePercent: number;
  salesEmails: string[];
  aiDailyLimitSegment: number;
  aiDailyLimitGenerate: number;
  maxUploadMb: number;
  uploadRetentionDays: number;
  showroomName: string;
  showroomAddress: string;
  showroomPhone: string;
  showroomWhatsapp: string;
  showroomEmail: string;
  showroomHours: string;
  showroomMapUrl: string;
  currency: string;
};

export const DEFAULT_SETTINGS: SiteSettings = {
  wastePercent: 10,
  salesEmails: [],
  aiDailyLimitSegment: 30,
  aiDailyLimitGenerate: 5,
  maxUploadMb: 12,
  uploadRetentionDays: 90,
  showroomName: "سيراميك غاليري",
  showroomAddress: "— يُضاف عنوان المعرض من لوحة الإدارة —",
  showroomPhone: "",
  showroomWhatsapp: "",
  showroomEmail: "",
  showroomHours: "السبت – الخميس: 9 صباحًا – 10 مساءً",
  showroomMapUrl: "",
  currency: "ر.س",
};

export async function getSettings(): Promise<SiteSettings> {
  const rows = await prisma.setting.findMany();
  const out: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const r of rows) if (r.key in DEFAULT_SETTINGS) out[r.key] = r.value;
  return out as SiteSettings;
}

export async function saveSettings(patch: Partial<SiteSettings>) {
  for (const [key, value] of Object.entries(patch)) {
    if (!(key in DEFAULT_SETTINGS) || value === undefined) continue;
    await prisma.setting.upsert({
      where: { key },
      create: { key, value: value as never },
      update: { value: value as never },
    });
  }
}
