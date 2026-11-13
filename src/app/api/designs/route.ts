import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { saveDesignImage } from "@/lib/images";
import { getVisitorId } from "@/lib/session";
import { fileUrl } from "@/lib/storage";

/** حفظ نتيجة المحاكاة (صورة + الأصناف المستخدمة) لإرفاقها بالطلب */
export async function POST(req: NextRequest) {
  const fd = await req.formData();
  const sid = await getVisitorId();
  const file = fd.get("image") as File | null;
  if (!file || typeof file === "string" || file.size > 15 * 1024 * 1024) return NextResponse.json({ error: "صورة غير صالحة" }, { status: 400 });
  const mode = String(fd.get("mode") ?? "visualizer-floor");
  if (!["visualizer-floor", "visualizer-bathroom"].includes(mode)) return NextResponse.json({ error: "وضع غير صالح" }, { status: 400 });
  const uploadId = String(fd.get("uploadId") ?? "") || null;
  if (uploadId && !(await prisma.upload.findFirst({ where: { id: uploadId, sessionId: sid } }))) return NextResponse.json({ error: "صورة غير مملوكة" }, { status: 403 });
  let materials: { productId: string; role: string; areaSqm?: number }[] = [];
  try {
    materials = JSON.parse(String(fd.get("materials") ?? "[]"));
  } catch {}
  // نتحقق أن كل الأصناف حقيقية وموجودة في قاعدة البيانات
  const ids = [...new Set(materials.map((m) => m.productId))];
  const found = await prisma.product.count({ where: { id: { in: ids } } });
  if (found !== ids.length) return NextResponse.json({ error: "صنف غير موجود" }, { status: 400 });
  const key = await saveDesignImage(Buffer.from(await file.arrayBuffer()), sid);
  let params = {};
  try { params = JSON.parse(String(fd.get("params") ?? "{}")); } catch {}
  const d = await prisma.design.create({ data: { sessionId: sid, uploadId, mode, resultPath: key, materials, params, provider: "webgl-local" } });
  return NextResponse.json({ id: d.id, url: fileUrl(key) });
}
