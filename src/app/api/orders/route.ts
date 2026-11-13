import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getVisitorId, getClientIp } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { consumeAiQuota } from "@/lib/ratelimit";
import { computeQuantity } from "@/lib/quantity";
import { notifyNewOrder } from "@/lib/notify";

const schema = z.object({
  customerName: z.string().trim().min(2, "الاسم مطلوب").max(120),
  phone: z.string().trim().regex(/^[+\d][\d\s-]{7,18}$/, "رقم الجوال غير صحيح"),
  city: z.string().trim().min(2, "المدينة مطلوبة").max(80),
  projectLocation: z.string().trim().max(300).optional().default(""),
  projectType: z.enum(["house", "villa", "apartment", "commercial"]),
  requestType: z.enum(["inquiry", "quote", "purchase"]),
  notes: z.string().trim().max(3000).optional().default(""),
  shareOriginalPhotos: z.boolean().default(false),
  designIds: z.array(z.string()).max(20).default([]),
  items: z
    .array(z.object({ productId: z.string(), usage: z.enum(["floor", "wall"]), baseSqm: z.number().min(0).max(100000), notes: z.string().max(500).optional().default(""), source: z.string().max(20).optional() }))
    .min(1, "قائمة الطلب فارغة")
    .max(60),
});

export async function POST(req: NextRequest) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" }, { status: 400 });
  const d = parsed.data;
  const sid = await getVisitorId();
  if (!(await consumeAiQuota("order" as never, [`session:${sid}`, `ip:${await getClientIp()}`], 10)))
    return NextResponse.json({ error: "عدد كبير من الطلبات اليوم. تواصل معنا هاتفيًا." }, { status: 429 });
  const s = await getSettings();
  // نعيد بناء كل بيانات الأصناف والكميات من قاعدة البيانات (لا نثق ببيانات المتصفح)
  const products = await prisma.product.findMany({ where: { id: { in: d.items.map((i) => i.productId) } }, include: { brand: true, size: true } });
  const pm = new Map(products.map((p) => [p.id, p]));
  const items = [];
  for (const it of d.items) {
    const p = pm.get(it.productId);
    if (!p) return NextResponse.json({ error: "أحد الأصناف لم يعد متاحًا — احذفه من القائمة" }, { status: 400 });
    const q = computeQuantity({ baseSqm: it.baseSqm, tileWidthCm: p.size.widthCm, tileLengthCm: p.size.lengthCm, wastePercent: s.wastePercent, tilesPerBox: p.tilesPerBox, sqmPerBox: p.sqmPerBox });
    items.push({
      productId: p.id, productName: p.name, brandName: p.brand.name, sku: p.sku, sizeLabel: p.size.label, usage: it.usage,
      baseSqm: q.baseSqm, wasteSqm: q.wasteSqm, totalSqm: q.totalSqm, tiles: q.baseSqm > 0 ? q.tiles : null, boxes: q.baseSqm > 0 ? q.boxes : null,
      unitPrice: p.showPrice ? p.price : null, notes: it.notes || null, source: it.source ?? null,
    });
  }
  const designs = await prisma.design.findMany({ where: { id: { in: d.designIds }, sessionId: sid }, select: { id: true } });
  const order = await prisma.order.create({
    data: {
      sessionId: sid, customerName: d.customerName, phone: d.phone, city: d.city, projectLocation: d.projectLocation || null,
      projectType: d.projectType, requestType: d.requestType, notes: d.notes || null, shareOriginalPhotos: d.shareOriginalPhotos,
      wastePercent: s.wastePercent, designIds: designs.map((x) => x.id),
      items: { create: items }, history: { create: { status: "NEW", text: "تم استلام الطلب من الموقع" } },
    },
  });
  await prisma.event.createMany({ data: items.map((i) => ({ type: "order", productId: i.productId, sessionId: sid })) });
  notifyNewOrder(order.id).catch((e) => console.error("notify failed", e));
  return NextResponse.json({ ok: true, number: order.number });
}
