import { NextRequest, NextResponse } from "next/server";
import { storage } from "@/lib/storage";
import { getStaff } from "@/lib/auth";
import { getVisitorId } from "@/lib/session";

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
    if (!staff && owner !== sid) return new NextResponse("forbidden", { status: 403 });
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
