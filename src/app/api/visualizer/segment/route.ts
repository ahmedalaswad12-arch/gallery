import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { storage } from "@/lib/storage";
import { getVisitorId, getClientIp } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { consumeAiQuota } from "@/lib/ratelimit";
import { getSegmentationProvider, localProvider, segmentRegion } from "@/lib/ai/segmentation";

export const maxDuration = 120;

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const { uploadId } = body;
  const sid = await getVisitorId();
  const up = await prisma.upload.findFirst({ where: { id: String(uploadId ?? ""), sessionId: sid } });
  if (!up) return NextResponse.json({ error: "الصورة غير موجودة" }, { status: 404 });
  const s = await getSettings();
  if (!(await consumeAiQuota("segment", [`session:${sid}`, `ip:${await getClientIp()}`], s.aiDailyLimitSegment)))
    return NextResponse.json({ error: "تجاوزت الحد اليومي للتعرف الآلي. يمكنك تحديد الأرضية يدويًا." }, { status: 429 });
  const img = await storage().get(up.path);
  if (!img) return NextResponse.json({ error: "الصورة غير متاحة" }, { status: 404 });
  // وضع الحمّام: تجزئة كل سطح داخل حدوده لاستبعاد الأدوات الصحية
  if (Array.isArray(body.regions)) {
    const regions = (body.regions as { id: string; polygon: [number, number][] }[]).slice(0, 8);
    const out: Record<string, string> = {};
    for (const r of regions) {
      if (!Array.isArray(r.polygon) || r.polygon.length < 3) continue;
      const pts = r.polygon.map(([x, y]) => [Number(x), Number(y)] as [number, number]);
      out[String(r.id)] = `data:image/png;base64,${(await segmentRegion(img, up.width, up.height, pts)).toString("base64")}`;
    }
    return NextResponse.json({ masks: out, provider: "local-cv" });
  }
  let provider = getSegmentationProvider();
  let r;
  try {
    r = await provider.segmentFloor(img, up.width, up.height);
  } catch (e) {
    console.error("segmentation failed, falling back to local:", (e as Error).message);
    provider = localProvider;
    r = await localProvider.segmentFloor(img, up.width, up.height);
  }
  return NextResponse.json({
    mask: `data:image/png;base64,${r.mask.toString("base64")}`,
    topY: r.topY,
    vpX: r.vpX,
    provider: r.provider,
    confidence: r.confidence,
  });
}
