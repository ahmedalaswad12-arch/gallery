import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getVisitorId, getClientIp } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { consumeAiQuota } from "@/lib/ratelimit";
import { productInclude, toDTO, type ProductDTO } from "@/lib/products";
import { STYLES, autoPick, roleAreas, loadTexture, bomLine, type Role, type StyleKey } from "@/lib/designer";
import { getImageGenProvider, localRenderer } from "@/lib/ai/generation";
import { saveDesignImage } from "@/lib/images";
import { storage, fileUrl } from "@/lib/storage";

export const maxDuration = 300;

const ROLES: Role[] = ["floor", "wallMain", "wallFeature", "shower"];

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });
  const style = String(body.style) as StyleKey;
  if (!(style in STYLES)) return NextResponse.json({ error: "اختر نمط التصميم" }, { status: 400 });
  const colors: string[] = Array.isArray(body.colors) ? body.colors.map(String).slice(0, 6) : [];
  const num = (v: unknown, d: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number(v) || d));
  const room = { length: num(body.room?.length, 2.5, 1, 12), width: num(body.room?.width, 2, 1, 12), height: num(body.room?.height, 2.8, 2, 5) };
  const sid = await getVisitorId();
  const s = await getSettings();

  // الأصناف: إما يختارها العميل (يجب أن تكون موجودة ومنشورة) أو تُختار تلقائيًا من المعرض
  const chosen: Partial<Record<Role, ProductDTO>> = {};
  const used: string[] = [];
  for (const role of ROLES) {
    const id = body.materials?.[role];
    if (id === "none") continue;
    if (id) {
      const row = await prisma.product.findFirst({ where: { id: String(id), published: true, brand: { contracted: true } }, include: productInclude });
      if (!row) return NextResponse.json({ error: "أحد الأصناف المختارة غير متاح" }, { status: 400 });
      chosen[role] = toDTO(row);
    }
  }
  for (const role of ROLES) {
    if (chosen[role] || body.materials?.[role] === "none") continue;
    if (role === "wallFeature" || role === "shower") {
      // الجدار المميز والدش: نختار صنفًا مختلفًا عن الجدار الرئيسي لإبراز التصميم
      const p = await autoPick(style, colors, role, [...used, chosen.wallMain?.id ?? ""]);
      if (p) chosen[role] = p;
    } else {
      const p = await autoPick(style, colors, role, used);
      if (p) chosen[role] = p;
    }
    if (chosen[role]) used.push(chosen[role]!.id);
  }
  if (!chosen.floor || !chosen.wallMain) return NextResponse.json({ error: "لا توجد أصناف كافية بخامات محاكاة في المعرض لإنشاء التصميم" }, { status: 422 });

  let upload = null;
  if (body.uploadId) {
    upload = await prisma.upload.findFirst({ where: { id: String(body.uploadId), sessionId: sid } });
    if (!upload) return NextResponse.json({ error: "الصورة غير موجودة" }, { status: 404 });
  }

  let provider = getImageGenProvider();
  if (provider.isGenerativeAI && !(await consumeAiQuota("generate", [`session:${sid}`, `ip:${await getClientIp()}`], s.aiDailyLimitGenerate))) {
    return NextResponse.json({ error: `وصلت للحد اليومي (${s.aiDailyLimitGenerate}) لتصاميم الذكاء الاصطناعي. حاول غدًا أو تواصل مع المعرض.` }, { status: 429 });
  }

  const areas = roleAreas(room, { shower: !!chosen.shower, wallFeature: !!chosen.wallFeature });
  const materials = ROLES.filter((r) => chosen[r]).map((r) => bomLine(chosen[r]!, r, areas[r], s.wastePercent));
  const design = await prisma.design.create({
    data: { sessionId: sid, uploadId: upload?.id, mode: "ai-designer", style, colors, materials, params: { room }, provider: provider.name, status: "pending" },
  });

  try {
    const genMats = await Promise.all(
      ROLES.filter((r) => chosen[r]).map(async (r) => {
        const p = chosen[r]!;
        return { role: r, name: p.name, sku: p.sku, sizeLabel: p.size.label, widthCm: p.size.widthCm, lengthCm: p.size.lengthCm, texture: await loadTexture(p), isWood: p.categories.some((c) => c.slug === "wood-look") };
      }),
    );
    const photo = upload ? await storage().get(upload.path) : null;
    let img: Buffer;
    try {
      img = await provider.generate({ photo, style, stylePrompt: STYLES[style].prompt, colors, materials: genMats, room });
    } catch (e) {
      console.error("image generation failed, using local renderer:", (e as Error).message);
      provider = localRenderer;
      img = await localRenderer.generate({ photo, style, stylePrompt: STYLES[style].prompt, colors, materials: genMats, room });
    }
    const key = await saveDesignImage(img, sid);
    await prisma.design.update({ where: { id: design.id }, data: { resultPath: key, status: "done", provider: provider.name } });
    for (const m of materials) await prisma.event.create({ data: { type: "try", productId: m.productId, sessionId: sid } });
    return NextResponse.json({
      id: design.id,
      image: fileUrl(key),
      provider: provider.name,
      generative: provider.isGenerativeAI,
      room,
      materials: materials.map((m) => ({ ...m, product: chosen[m.role as Role] })),
    });
  } catch (e) {
    await prisma.design.update({ where: { id: design.id }, data: { status: "failed", error: (e as Error).message } });
    return NextResponse.json({ error: "تعذّر إنشاء التصميم: " + (e as Error).message }, { status: 500 });
  }
}
