"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { attachImages } from "@/lib/product-images";
import { storage } from "@/lib/storage";
import type { ImageKind, ProductStatus } from "@prisma/client";

const num = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim().replace(",", ".");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};
const str = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  return s || null;
};

export async function saveProduct(_: unknown, fd: FormData) {
  await requireStaff("products");
  const id = str(fd.get("id"));
  const sizeId = String(fd.get("sizeId") ?? "");
  const size = await prisma.tileSize.findUnique({ where: { id: sizeId } });
  const name = str(fd.get("name"));
  const sku = str(fd.get("sku"));
  const brandId = str(fd.get("brandId"));
  if (!name || !sku || !brandId || !size) return { error: "الاسم ورقم الصنف والشركة والمقاس حقول إلزامية" };
  const tilesPerBox = num(fd.get("tilesPerBox"));
  let sqmPerBox = num(fd.get("sqmPerBox"));
  if (!sqmPerBox && tilesPerBox) sqmPerBox = Math.round(tilesPerBox * size.widthCm * size.lengthCm) / 10000;
  const data = {
    name,
    nameEn: str(fd.get("nameEn")),
    sku,
    refCode: str(fd.get("refCode")),
    description: str(fd.get("description")),
    brandId,
    sizeId,
    finishId: str(fd.get("finishId")),
    colorId: str(fd.get("colorId")),
    usages: fd.getAll("usages").map(String),
    styleTags: fd.getAll("styleTags").map(String),
    thicknessMm: num(fd.get("thicknessMm")),
    price: num(fd.get("price")),
    showPrice: fd.get("showPrice") === "on",
    status: (str(fd.get("status")) ?? "AVAILABLE") as ProductStatus,
    stockSqm: num(fd.get("stockSqm")),
    tilesPerBox: tilesPerBox ? Math.round(tilesPerBox) : null,
    sqmPerBox,
    featured: fd.get("featured") === "on",
    published: fd.get("published") === "on",
  };
  const categoryIds = fd.getAll("categoryIds").map(String);
  let productId = id;
  try {
    if (id) {
      await prisma.product.update({
        where: { id },
        data: { ...data, categories: { deleteMany: {}, create: categoryIds.map((categoryId) => ({ categoryId })) } },
      });
    } else {
      const p = await prisma.product.create({ data: { ...data, categories: { create: categoryIds.map((categoryId) => ({ categoryId })) } } });
      productId = p.id;
    }
    await attachImages(productId!, fd.getAll("catalogImages") as File[], "CATALOG");
    await attachImages(productId!, fd.getAll("galleryImages") as File[], "GALLERY");
    await attachImages(productId!, fd.getAll("textureImages") as File[], "TEXTURE");
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes("Unique constraint")) return { error: "رقم الصنف مستخدم مسبقًا لنفس الشركة" };
    return { error: msg };
  }
  revalidatePath("/admin/products");
  if (!id) redirect(`/admin/products/${productId}?created=1`);
  return { ok: "تم الحفظ" };
}

export async function deleteProduct(id: string) {
  await requireStaff("products");
  const imgs = await prisma.productImage.findMany({ where: { productId: id } });
  const ordered = await prisma.orderItem.count({ where: { productId: id } });
  if (ordered > 0) {
    // نحتفظ بالصنف لأنه مرتبط بطلبات سابقة — نخفيه فقط
    await prisma.product.update({ where: { id }, data: { published: false } });
  } else {
    await prisma.product.delete({ where: { id } });
    for (const i of imgs) for (const k of [i.originalPath, i.previewPath, i.thumbPath]) await storage().remove(k).catch(() => {});
  }
  revalidatePath("/admin/products");
  redirect("/admin/products");
}

export async function deleteImage(imageId: string) {
  await requireStaff("products");
  const i = await prisma.productImage.delete({ where: { id: imageId } });
  for (const k of [i.originalPath, i.previewPath, i.thumbPath]) await storage().remove(k).catch(() => {});
  revalidatePath(`/admin/products/${i.productId}`);
}

export async function setImageKind(imageId: string, kind: ImageKind) {
  await requireStaff("products");
  const img = await prisma.productImage.findUniqueOrThrow({ where: { id: imageId } });
  if (kind === "TEXTURE" && img.kind !== "TEXTURE") {
    // إعادة توليد معاينة عالية الدقة من الأصل
    const buf = await storage().get(img.originalPath);
    if (buf) {
      const sharp = (await import("sharp")).default;
      const preview = await sharp(buf).rotate().resize(2048, 2048, { fit: "inside", withoutEnlargement: true }).webp({ quality: 92 }).toBuffer();
      await storage().put(img.previewPath, preview, "image/webp");
    }
  }
  await prisma.productImage.update({ where: { id: imageId }, data: { kind } });
  revalidatePath(`/admin/products/${img.productId}`);
}

export async function makePrimary(imageId: string) {
  await requireStaff("products");
  const img = await prisma.productImage.findUniqueOrThrow({ where: { id: imageId } });
  const all = await prisma.productImage.findMany({ where: { productId: img.productId }, orderBy: { sortOrder: "asc" } });
  const ordered = [img, ...all.filter((a) => a.id !== img.id)];
  await prisma.$transaction(ordered.map((a, i) => prisma.productImage.update({ where: { id: a.id }, data: { sortOrder: i } })));
  revalidatePath(`/admin/products/${img.productId}`);
}

export async function toggleProduct(id: string, field: "published" | "featured") {
  await requireStaff("products");
  const p = await prisma.product.findUniqueOrThrow({ where: { id } });
  await prisma.product.update({ where: { id }, data: { [field]: !p[field] } });
  revalidatePath("/admin/products");
}
