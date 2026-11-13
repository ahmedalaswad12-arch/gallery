import { NextRequest, NextResponse } from "next/server";
import { storage } from "@/lib/storage";
import { getStaff } from "@/lib/auth";
import { getVisitorId } from "@/lib/session";
import { prisma } from "@/lib/db";

/** الموظف يرى التصاميم المرفقة بطلبات، والصور الأصلية فقط إذا وافق العميل على إرسالها */
async function staffMayView(key: string) {
  if (key.startsWith("private/outbox/")) return true;
  if (key.startsWith("private/designs/")) {
    const d = await prisma.design.findFirst({ where: { resultPath: key }, select: { id: true } });
    if (!d) return false;
    return !!(await prisma.order.findFirst({ where: { designIds: { has: d.id } }, select: { id: true } }));
  }
  if (key.startsWith("private/uploads/")) {
    const up = await prisma.upload.findFirst({ where: { path: key }, include: { designs: { select: { id: true } } } });
    if (!up || !up.designs.length) return false;
    return !!(await prisma.order.findFirst({ where: { shareOriginalPhotos: true, designIds: { hasSome: up.designs.map((x) => x.id) } }, select: { id: true } }));
  }
  return false;
}

const TYPES: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", svg: "image/svg+xml",
  avif: "image/avif", gif: "image/gif", heic: "image/heic", heif: "image/heif",
};

export async function GET(_req: NextRequest, ctx: { params: Promise<{ key: string[] }> }) {
  const { key: parts } = await ctx.params;
  const key = parts.map(decodeURIComponent).join("/");
  if (key.includes("..")) return new NextResponse("bad", { status: 400 });
  const isPrivate = key.startsWith("private/");
  if (!key.startsWith("public/") && !isPrivate) return new NextResponse("not found", { status: 404 });

  if (isPrivate) {
    // صور العملاء: لصاحب الجلسة أو لموظفي المعرض فقط
    const owner = key.split("/")[2];
    const staff = await getStaff();
    const sid = await getVisitorId();
    if (owner !== sid) {
      if (!staff) return new NextResponse("forbidden", { status: 403 });
      if (!(await staffMayView(key))) return new NextResponse("forbidden", { status: 403 });
    }
  }
  const data = await storage().get(key);
  if (!data) return new NextResponse("not found", { status: 404 });
  const ext = key.split(".").pop()!.toLowerCase();
  return new NextResponse(new Uint8Array(data), {
    headers: {
      "Content-Type": TYPES[ext] ?? "application/octet-stream",
      "Cache-Control": isPrivate ? "private, no-store" : "public, max-age=31536000, immutable",
      ...(ext === "svg" ? { "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'" } : {}),
    },
  });
}
