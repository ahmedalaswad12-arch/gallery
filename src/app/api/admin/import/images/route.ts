import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getStaff, hasPerm } from "@/lib/auth";
import { attachImages } from "@/lib/product-images";

/**
 * رفع صور بالجملة: اسم الملف = رقم الصنف.
 * SKU.jpg ← صورة كتالوج (أو عرض إن وُجدت كتالوج)
 * SKU_texture.jpg أو SKU-tex.jpg ← خامة للمحاكاة
 * SKU_2.jpg ← صورة عرض إضافية
 */
export async function POST(req: NextRequest) {
  const s = await getStaff();
  if (!s || !hasPerm(s, "products")) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  const fd = await req.formData();
  const file = fd.get("file") as File | null;
  const brandId = String(fd.get("brandId") || "") || undefined;
  if (!file) return NextResponse.json({ error: "لا يوجد ملف" }, { status: 400 });
  const base = file.name.replace(/\.[^.]+$/, "");
  const isTexture = /[_\-\s](texture|tex|خامة)$/i.test(base);
  const isCatalog = /[_\-\s](catalog|cat|كتالوج)$/i.test(base);
  const sku = base.replace(/[_\-\s](texture|tex|خامة|catalog|cat|كتالوج|\d{1,2})$/i, "").trim();
  const matches = await prisma.product.findMany({
    where: { sku: { equals: sku, mode: "insensitive" }, ...(brandId ? { brandId } : {}) },
    include: { images: true },
  });
  if (matches.length === 0) return NextResponse.json({ file: file.name, ok: false, message: `لا يوجد صنف برقم ${sku}` });
  if (matches.length > 1) return NextResponse.json({ file: file.name, ok: false, message: `رقم ${sku} موجود لدى أكثر من شركة — حدد الشركة` });
  const p = matches[0];
  const kind = isTexture ? "TEXTURE" : isCatalog || !p.images.some((i) => i.kind === "CATALOG") ? "CATALOG" : "GALLERY";
  try {
    await attachImages(p.id, [file], kind);
  } catch (e) {
    return NextResponse.json({ file: file.name, ok: false, message: (e as Error).message });
  }
  return NextResponse.json({ file: file.name, ok: true, message: `${p.name} ← ${kind === "TEXTURE" ? "خامة" : kind === "CATALOG" ? "كتالوج" : "عرض"}` });
}
