"use server";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { ADMIN_COOKIE, signStaffToken } from "@/lib/auth";
import { getClientIp } from "@/lib/session";

const attempts = new Map<string, { n: number; until: number }>();

export async function login(_: unknown, fd: FormData) {
  const ip = await getClientIp();
  const a = attempts.get(ip);
  if (a && a.until > Date.now()) return { error: "محاولات كثيرة. حاول بعد دقائق." };
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.active || !(await bcrypt.compare(password, user.passwordHash))) {
    const n = (a?.n ?? 0) + 1;
    attempts.set(ip, { n, until: n >= 5 ? Date.now() + 10 * 60_000 : 0 });
    return { error: "البريد أو كلمة المرور غير صحيحة" };
  }
  attempts.delete(ip);
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  const token = await signStaffToken({
    uid: user.id,
    role: user.role,
    name: user.name,
    canManageProducts: user.canManageProducts,
    canExport: user.canExport,
  });
  (await cookies()).set(ADMIN_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 12 * 3600,
  });
  const next = String(fd.get("next") ?? "");
  redirect(next.startsWith("/admin") ? next : "/admin");
}

export async function logout() {
  (await cookies()).delete(ADMIN_COOKIE);
  redirect("/admin/login");
}
