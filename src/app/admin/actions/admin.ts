"use server";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { saveSettings } from "@/lib/settings";

export async function saveUser(_: unknown, fd: FormData) {
  const me = await requireStaff("admin");
  const id = String(fd.get("id") ?? "") || null;
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const name = String(fd.get("name") ?? "").trim();
  const password = String(fd.get("password") ?? "");
  const role = fd.get("role") === "ADMIN" ? "ADMIN" : "SALES";
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) return { error: "الاسم والبريد مطلوبان" };
  if (!id && password.length < 8) return { error: "كلمة المرور 8 أحرف على الأقل" };
  if (password && password.length < 8) return { error: "كلمة المرور 8 أحرف على الأقل" };
  const data = {
    email, name, role: role as "ADMIN" | "SALES",
    active: fd.get("active") === "on",
    canManageProducts: fd.get("canManageProducts") === "on",
    canExport: fd.get("canExport") === "on",
    ...(password ? { passwordHash: await bcrypt.hash(password, 10) } : {}),
  };
  if (id === me.uid && (!data.active || data.role !== "ADMIN")) return { error: "لا يمكنك تعطيل حسابك أو إزالة صلاحية المدير عن نفسك" };
  try {
    if (id) await prisma.user.update({ where: { id }, data });
    else await prisma.user.create({ data: { ...data, passwordHash: data.passwordHash! } });
  } catch {
    return { error: "البريد مستخدم مسبقًا" };
  }
  revalidatePath("/admin/users");
  return { ok: "تم الحفظ" };
}

export async function saveSiteSettings(_: unknown, fd: FormData) {
  await requireStaff("admin");
  const g = (k: string) => String(fd.get(k) ?? "").trim();
  const waste = Number(g("wastePercent"));
  if (!(waste >= 0 && waste <= 50)) return { error: "نسبة الهدر بين 0 و50" };
  await saveSettings({
    wastePercent: waste,
    salesEmails: g("salesEmails").split(/[,\s،]+/).filter((e) => /^\S+@\S+\.\S+$/.test(e)),
    aiDailyLimitSegment: Math.max(0, Number(g("aiDailyLimitSegment")) || 0),
    aiDailyLimitGenerate: Math.max(0, Number(g("aiDailyLimitGenerate")) || 0),
    maxUploadMb: Math.min(30, Math.max(1, Number(g("maxUploadMb")) || 12)),
    uploadRetentionDays: Math.max(1, Number(g("uploadRetentionDays")) || 90),
    showroomName: g("showroomName"), showroomAddress: g("showroomAddress"), showroomPhone: g("showroomPhone"),
    showroomWhatsapp: g("showroomWhatsapp"), showroomEmail: g("showroomEmail"), showroomHours: g("showroomHours"),
    showroomMapUrl: /^https?:\/\//.test(g("showroomMapUrl")) ? g("showroomMapUrl") : "", currency: g("currency") || "ر.س",
  });
  revalidatePath("/", "layout");
  return { ok: "تم حفظ الإعدادات" };
}
