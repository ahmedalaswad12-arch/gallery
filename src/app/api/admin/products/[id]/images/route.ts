import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getStaff, hasPerm } from "@/lib/auth";
import { attachImages } from "@/lib/product-images";
import type { ImageKind } from "@prisma/client";

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const s = await getStaff();
  if (!s || !hasPerm(s, "products")) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  const { id } = await ctx.params;
  const fd = await req.formData();
  const kind = (String(fd.get("kind")) || "GALLERY") as ImageKind;
  if (!["CATALOG", "GALLERY", "TEXTURE"].includes(kind)) return NextResponse.json({ error: "نوع غير صالح" }, { status: 400 });
  try {
    await attachImages(id, fd.getAll("files") as File[], kind);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
  revalidatePath(`/admin/products/${id}`);
  return NextResponse.json({ ok: true });
}
