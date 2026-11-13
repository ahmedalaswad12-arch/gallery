"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { saveLogo } from "@/lib/images";
import { storage } from "@/lib/storage";

function slugify(s: string) {
  const base = s.toLowerCase().trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
  return base || `brand-${Date.now()}`;
}

export async function saveBrand(_: unknown, fd: FormData) {
  await requireStaff("products");
  const id = String(fd.get("id") ?? "") || null;
  const name = String(fd.get("name") ?? "").trim();
  if (!name) return { error: "اسم الشركة مطلوب" };
  const website = String(fd.get("website") ?? "").trim() || null;
  if (website && !/^https?:\/\//.test(website)) return { error: "الرابط يجب أن يبدأ بـ https://" };
  const data = {
    name,
    nameEn: String(fd.get("nameEn") ?? "").trim() || null,
    website,
    country: String(fd.get("country") ?? "").trim() || null,
    description: String(fd.get("description") ?? "").trim() || null,
    contracted: fd.get("contracted") === "on",
    sortOrder: Number(fd.get("sortOrder")) || 0,
  };
  const logo = fd.get("logo") as File | null;
  let logoPath: string | undefined;
  if (logo && typeof logo !== "string" && logo.size > 0) {
    if (logo.size > 5 * 1024 * 1024) return { error: "الشعار أكبر من 5MB" };
    try {
      logoPath = await saveLogo(Buffer.from(await logo.arrayBuffer()), logo.type);
    } catch (e) {
      return { error: (e as Error).message };
    }
  }
  if (id) {
    await prisma.brand.update({ where: { id }, data: { ...data, ...(logoPath ? { logoPath } : {}) } });
  } else {
    let slug = slugify(String(fd.get("nameEn") || name));
    if (await prisma.brand.findUnique({ where: { slug } })) slug = `${slug}-${Date.now().toString(36)}`;
    await prisma.brand.create({ data: { ...data, slug, logoPath } });
  }
  revalidatePath("/admin/brands");
  revalidatePath("/");
  return { ok: "تم الحفظ" };
}

export async function deleteBrand(id: string) {
  await requireStaff("products");
  const count = await prisma.product.count({ where: { brandId: id } });
  if (count > 0) {
    // لا نحذف شركة لها أصناف — نوقف ظهورها فقط
    await prisma.brand.update({ where: { id }, data: { contracted: false } });
  } else {
    const b = await prisma.brand.delete({ where: { id } });
    if (b.logoPath) await storage().remove(b.logoPath).catch(() => {});
  }
  revalidatePath("/admin/brands");
  revalidatePath("/");
}

/** حذف كل البيانات التجريبية بعد إدخال المنتجات الحقيقية */
export async function purgeDemo() {
  const s = await requireStaff("admin");
  void s;
  const demo = await prisma.product.findMany({ where: { isDemo: true }, include: { images: true } });
  for (const p of demo) {
    const ordered = await prisma.orderItem.count({ where: { productId: p.id } });
    if (ordered) {
      await prisma.product.update({ where: { id: p.id }, data: { published: false } });
      continue;
    }
    await prisma.product.delete({ where: { id: p.id } });
    for (const i of p.images) for (const k of [i.originalPath, i.previewPath, i.thumbPath]) await storage().remove(k).catch(() => {});
  }
  const brands = await prisma.brand.findMany({ where: { isDemo: true }, include: { _count: { select: { products: true } } } });
  for (const b of brands) {
    if (b._count.products === 0) await prisma.brand.delete({ where: { id: b.id } });
    else await prisma.brand.update({ where: { id: b.id }, data: { contracted: false } });
  }
  revalidatePath("/", "layout");
}

type AttrKind = "category" | "size" | "finish" | "color";

export async function saveAttr(kind: AttrKind, _: unknown, fd: FormData) {
  await requireStaff("products");
  const g = (k: string) => String(fd.get(k) ?? "").trim();
  try {
    if (kind === "category") {
      const name = g("name");
      if (!name) return { error: "الاسم مطلوب" };
      await prisma.category.create({ data: { name, nameEn: g("nameEn") || null, slug: slugify(g("nameEn") || name) } });
    } else if (kind === "size") {
      const w = Number(g("widthCm").replace(",", ".")), l = Number(g("lengthCm").replace(",", "."));
      if (!(w > 0 && l > 0)) return { error: "أدخل العرض والطول بالسنتيمتر" };
      await prisma.tileSize.create({ data: { widthCm: w, lengthCm: l, label: `${w}×${l}` } });
    } else if (kind === "finish") {
      if (!g("name")) return { error: "الاسم مطلوب" };
      await prisma.finish.create({ data: { name: g("name"), nameEn: g("nameEn") || null, sheen: g("sheen") || "matte" } });
    } else {
      if (!g("name")) return { error: "الاسم مطلوب" };
      await prisma.color.create({ data: { name: g("name"), nameEn: g("nameEn") || null, hex: g("hex") || "#cccccc" } });
    }
  } catch (e) {
    return { error: (e as Error).message.includes("Unique") ? "موجود مسبقًا" : (e as Error).message };
  }
  revalidatePath("/admin/attributes");
  return { ok: "تمت الإضافة" };
}

export async function deleteAttr(kind: AttrKind, id: string) {
  await requireStaff("products");
  try {
    if (kind === "category") await prisma.category.delete({ where: { id } });
    if (kind === "size") await prisma.tileSize.delete({ where: { id } });
    if (kind === "finish") await prisma.finish.delete({ where: { id } });
    if (kind === "color") await prisma.color.delete({ where: { id } });
  } catch {
    // مقاس مستخدم في أصناف لا يمكن حذفه
  }
  revalidatePath("/admin/attributes");
}
