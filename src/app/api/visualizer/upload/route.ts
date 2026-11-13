import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { saveCustomerPhoto } from "@/lib/images";
import { getVisitorId, getClientIp } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { consumeAiQuota } from "@/lib/ratelimit";
import { fileUrl } from "@/lib/storage";

export async function POST(req: NextRequest) {
  const fd = await req.formData();
  if (fd.get("consent") !== "true") return NextResponse.json({ error: "يجب الموافقة على معالجة الصورة أولًا" }, { status: 400 });
  const file = fd.get("file") as File | null;
  const purpose = String(fd.get("purpose") ?? "ROOM");
  if (!["ROOM", "BATHROOM", "DESIGNER"].includes(purpose)) return NextResponse.json({ error: "غرض غير صالح" }, { status: 400 });
  if (!file || typeof file === "string") return NextResponse.json({ error: "لم يتم اختيار صورة" }, { status: 400 });
  const s = await getSettings();
  if (file.size > s.maxUploadMb * 1024 * 1024) return NextResponse.json({ error: `حجم الصورة أكبر من ${s.maxUploadMb} ميجابايت` }, { status: 413 });
  if (!file.type.startsWith("image/")) return NextResponse.json({ error: "الملف ليس صورة" }, { status: 400 });
  const sid = await getVisitorId();
  const ip = await getClientIp();
  if (!(await consumeAiQuota("upload" as never, [`session:${sid}`, `ip:${ip}`], 40)))
    return NextResponse.json({ error: "تجاوزت الحد اليومي لرفع الصور. حاول غدًا أو تواصل مع المعرض." }, { status: 429 });
  try {
    const saved = await saveCustomerPhoto(Buffer.from(await file.arrayBuffer()), sid);
    const up = await prisma.upload.create({ data: { sessionId: sid, purpose: purpose as never, path: saved.key, width: saved.width, height: saved.height, consentAt: new Date() } });
    return NextResponse.json({ id: up.id, url: fileUrl(saved.key), width: saved.width, height: saved.height });
  } catch {
    return NextResponse.json({ error: "تعذّرت قراءة الصورة. جرّب صورة JPG أو PNG." }, { status: 400 });
  }
}
