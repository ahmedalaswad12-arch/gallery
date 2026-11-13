import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getVisitorId } from "@/lib/session";

const TYPES = new Set(["view", "try", "cart_add"]);

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const type = String(body.type ?? "");
  const productId = typeof body.productId === "string" ? body.productId : undefined;
  if (!TYPES.has(type)) return NextResponse.json({ ok: false }, { status: 400 });
  if (productId) {
    const exists = await prisma.product.findUnique({ where: { id: productId }, select: { id: true } });
    if (!exists) return NextResponse.json({ ok: false }, { status: 404 });
  }
  const sessionId = await getVisitorId();
  await prisma.event.create({ data: { type, productId, sessionId } });
  if (productId && type === "try") await prisma.product.update({ where: { id: productId }, data: { tries: { increment: 1 } } });
  return NextResponse.json({ ok: true });
}
