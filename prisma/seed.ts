/* eslint-disable no-console */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import sharp from "sharp";
import { renderTexture, logoSvg, type TextureSpec } from "./textures";
import { saveProductImage } from "../src/lib/images";
import { storage } from "../src/lib/storage";

const prisma = new PrismaClient();

const CATEGORIES = [
  ["مظهر رخامي", "Marble look", "marble-look"],
  ["مظهر خشبي", "Wood look", "wood-look"],
  ["مظهر حجري", "Stone look", "stone-look"],
  ["مظهر إسمنتي", "Concrete look", "concrete-look"],
  ["ألوان سادة", "Plain colors", "plain"],
  ["موزاييك وديكور", "Mosaic & decor", "decor"],
] as const;

const FINISHES = [
  ["مطفي", "Matte", "matte"],
  ["لامع", "Polished", "glossy"],
  ["نصف لامع", "Satin", "satin"],
  ["خشن مانع للانزلاق", "Anti-slip", "matte"],
] as const;

const COLORS = [
  ["أبيض", "White", "#f2f0ec"],
  ["رمادي", "Grey", "#9a9a98"],
  ["بيج", "Beige", "#d8c7a8"],
  ["أسود", "Black", "#2a2a2a"],
  ["بني", "Brown", "#7a5838"],
  ["أخضر", "Green", "#4d6b55"],
  ["كريمي", "Cream", "#ece2cf"],
  ["ذهبي", "Gold", "#c9a961"],
] as const;

const SIZES: [string, number, number][] = [
  ["10×10", 10, 10],
  ["7.5×30", 7.5, 30],
  ["20×120", 20, 120],
  ["30×60", 30, 60],
  ["60×60", 60, 60],
  ["80×80", 80, 80],
  ["60×120", 60, 120],
  ["120×120", 120, 120],
  ["120×240", 120, 240],
];

const BRANDS = [
  { name: "مورد تجريبي (أ)", nameEn: "Demo Supplier A", slug: "demo-a", color: "#8a6d3b" },
  { name: "مورد تجريبي (ب)", nameEn: "Demo Supplier B", slug: "demo-b", color: "#3d5a6c" },
  { name: "مورد تجريبي (ج)", nameEn: "Demo Supplier C", slug: "demo-c", color: "#5c4b51" },
  { name: "مورد تجريبي (د)", nameEn: "Demo Supplier D", slug: "demo-d", color: "#4a6741" },
];

type P = {
  name: string; brand: string; sku: string; size: string; finish: string; color: string;
  cats: string[]; usages: string[]; styles: string[]; price?: number; status?: "AVAILABLE" | "OUT_OF_STOCK" | "ON_ORDER";
  tilesPerBox?: number; tex: TextureSpec; featured?: boolean;
};

const PRODUCTS: P[] = [
  { name: "رخام أبيض مُعرّق – تجريبي", brand: "demo-a", sku: "DA-1001", size: "60×120", finish: "لامع", color: "أبيض", cats: ["marble-look"], usages: ["floor", "wall", "bathroom"], styles: ["luxury", "marble", "classic", "modern"], price: 95, tilesPerBox: 2, featured: true,
    tex: { type: "marble", base: "#f4f2ee", vein: "#8f8a84", vein2: "#c9b48a", scale: 2.2, sharp: 12, seed: 11 } },
  { name: "رخام رمادي ناعم – تجريبي", brand: "demo-a", sku: "DA-1002", size: "60×60", finish: "مطفي", color: "رمادي", cats: ["marble-look"], usages: ["floor", "wall", "bathroom", "kitchen"], styles: ["modern", "marble", "minimal"], price: 62, tilesPerBox: 4,
    tex: { type: "marble", base: "#d9d8d5", vein: "#7c7b78", scale: 3, sharp: 22, seed: 12 } },
  { name: "رخام أسود فاخر – تجريبي", brand: "demo-a", sku: "DA-1003", size: "120×120", finish: "لامع", color: "أسود", cats: ["marble-look"], usages: ["floor", "wall", "bathroom"], styles: ["luxury", "modern", "marble"], price: 180, tilesPerBox: 1, featured: true,
    tex: { type: "marble", base: "#1d1d1f", vein: "#d8d2c8", vein2: "#b08d57", scale: 2, sharp: 26, seed: 13 } },
  { name: "رخام ذهبي العروق – تجريبي", brand: "demo-c", sku: "DC-3001", size: "60×120", finish: "لامع", color: "كريمي", cats: ["marble-look"], usages: ["floor", "wall", "bathroom"], styles: ["luxury", "classic", "marble"], price: 140, tilesPerBox: 2, featured: true,
    tex: { type: "marble", base: "#efe6d6", vein: "#a8834a", vein2: "#6e5a44", scale: 2.5, sharp: 16, seed: 31 } },
  { name: "رخام كريمي كلاسيكي – تجريبي", brand: "demo-c", sku: "DC-3002", size: "80×80", finish: "نصف لامع", color: "كريمي", cats: ["marble-look"], usages: ["floor", "wall"], styles: ["classic", "warm"], price: 78, tilesPerBox: 3,
    tex: { type: "marble", base: "#e9dfcb", vein: "#bca98a", scale: 4, sharp: 10, seed: 32 } },
  { name: "خشب سنديان فاتح – تجريبي", brand: "demo-b", sku: "DB-2001", size: "20×120", finish: "مطفي", color: "بيج", cats: ["wood-look"], usages: ["floor"], styles: ["warm", "modern", "minimal"], price: 70, tilesPerBox: 6, featured: true,
    tex: { type: "wood", light: "#d6b78f", dark: "#a07a52", seed: 21 } },
  { name: "خشب جوز داكن – تجريبي", brand: "demo-b", sku: "DB-2002", size: "20×120", finish: "مطفي", color: "بني", cats: ["wood-look"], usages: ["floor", "wall"], styles: ["warm", "classic"], price: 74, tilesPerBox: 6,
    tex: { type: "wood", light: "#8a6040", dark: "#4f3320", seed: 22 } },
  { name: "إسمنتي رمادي – تجريبي", brand: "demo-b", sku: "DB-2003", size: "60×60", finish: "مطفي", color: "رمادي", cats: ["concrete-look"], usages: ["floor", "wall", "kitchen", "bathroom"], styles: ["modern", "minimal"], price: 48, tilesPerBox: 4,
    tex: { type: "concrete", base: "#a3a19c", seed: 23 } },
  { name: "حجر ترافرتين بيج – تجريبي", brand: "demo-c", sku: "DC-3003", size: "60×60", finish: "مطفي", color: "بيج", cats: ["stone-look"], usages: ["floor", "wall", "bathroom"], styles: ["warm", "classic"], price: 66, tilesPerBox: 4,
    tex: { type: "travertine", base: "#e2d2b6", dark: "#b49d78", seed: 33 } },
  { name: "تيرازو فاتح – تجريبي", brand: "demo-d", sku: "DD-4001", size: "60×60", finish: "نصف لامع", color: "أبيض", cats: ["decor"], usages: ["floor", "wall", "kitchen"], styles: ["modern"], price: 85, tilesPerBox: 4,
    tex: { type: "terrazzo", base: "#ece8e1", chips: ["#9a9a98", "#c9b28c", "#5f5f5f", "#d8a48f", "#ffffff"], seed: 41 } },
  { name: "حجر أردوازي خارجي – تجريبي", brand: "demo-d", sku: "DD-4002", size: "60×60", finish: "خشن مانع للانزلاق", color: "أسود", cats: ["stone-look"], usages: ["outdoor", "floor"], styles: ["modern"], price: 58, tilesPerBox: 4, status: "ON_ORDER",
    tex: { type: "slate", base: "#55585a", dark: "#2c2e30", seed: 42 } },
  { name: "سادة رملي – تجريبي", brand: "demo-d", sku: "DD-4003", size: "30×60", finish: "مطفي", color: "بيج", cats: ["plain"], usages: ["wall", "bathroom", "kitchen"], styles: ["minimal", "warm"], price: 35, tilesPerBox: 8,
    tex: { type: "plain", base: "#d9cbb3", seed: 43, variation: 0.06 } },
  { name: "سبواي أبيض لامع – تجريبي", brand: "demo-a", sku: "DA-1004", size: "7.5×30", finish: "لامع", color: "أبيض", cats: ["plain", "decor"], usages: ["wall", "bathroom", "kitchen"], styles: ["modern", "minimal", "classic"], price: 55, tilesPerBox: 44,
    tex: { type: "plain", base: "#f5f4f0", seed: 14, bevel: true, variation: 0.03 } },
  { name: "زليج أخضر – تجريبي", brand: "demo-d", sku: "DD-4004", size: "10×10", finish: "لامع", color: "أخضر", cats: ["decor"], usages: ["wall", "bathroom", "kitchen"], styles: ["modern", "warm"], price: 120, tilesPerBox: 50, status: "OUT_OF_STOCK",
    tex: { type: "plain", base: "#4f7462", seed: 44, bevel: true, variation: 0.22 } },
  { name: "سادة أبيض ثلجي – تجريبي", brand: "demo-b", sku: "DB-2004", size: "120×240", finish: "مطفي", color: "أبيض", cats: ["plain"], usages: ["wall", "floor", "bathroom"], styles: ["minimal", "modern", "luxury"], price: 160, tilesPerBox: 1,
    tex: { type: "plain", base: "#efeeea", seed: 24, variation: 0.03 } },
];

async function main() {
  console.log("• المستخدمون");
  const email = process.env.ADMIN_EMAIL ?? "admin@ceramic-gallery.local";
  const pass = process.env.ADMIN_PASSWORD ?? "ChangeMe!2026";
  await prisma.user.upsert({
    where: { email },
    create: { email, name: "مدير النظام", role: "ADMIN", passwordHash: await bcrypt.hash(pass, 10), canManageProducts: true },
    update: {},
  });

  console.log("• التصنيفات والخصائص");
  for (const [i, [name, nameEn, slug]] of CATEGORIES.entries())
    await prisma.category.upsert({ where: { slug }, create: { name, nameEn, slug, sortOrder: i }, update: {} });
  for (const [name, nameEn, sheen] of FINISHES) await prisma.finish.upsert({ where: { name }, create: { name, nameEn, sheen }, update: {} });
  for (const [name, nameEn, hex] of COLORS) await prisma.color.upsert({ where: { name }, create: { name, nameEn, hex }, update: {} });
  for (const [label, w, l] of SIZES) await prisma.tileSize.upsert({ where: { label }, create: { label, widthCm: w, lengthCm: l }, update: {} });

  if (process.env.SEED_DEMO === "false") return;
  console.log("• شركات ومنتجات تجريبية (موسومة isDemo)");
  const brandIds: Record<string, string> = {};
  for (const [i, b] of BRANDS.entries()) {
    const key = `public/logos/${b.slug}.svg`;
    await storage().put(key, logoSvg(b.name, "DEMO · بيانات تجريبية", b.color), "image/svg+xml");
    const row = await prisma.brand.upsert({
      where: { slug: b.slug },
      create: { name: b.name, nameEn: b.nameEn, slug: b.slug, logoPath: key, isDemo: true, contracted: true, sortOrder: i, description: "شركة تجريبية لأغراض العرض فقط — احذفها بعد إضافة الشركات المتعاقد معها." },
      update: { logoPath: key },
    });
    brandIds[b.slug] = row.id;
  }

  const cats = Object.fromEntries((await prisma.category.findMany()).map((c) => [c.slug, c.id]));
  const fin = Object.fromEntries((await prisma.finish.findMany()).map((c) => [c.name, c.id]));
  const col = Object.fromEntries((await prisma.color.findMany()).map((c) => [c.name, c.id]));
  const sizes = Object.fromEntries((await prisma.tileSize.findMany()).map((c) => [c.label, c]));

  for (const [i, p] of PRODUCTS.entries()) {
    const exists = await prisma.product.findUnique({ where: { brandId_sku: { brandId: brandIds[p.brand], sku: p.sku } } });
    // --refresh-demo-images: إعادة توليد صور الأصناف التجريبية فقط (دون حذف أي بيانات أخرى)
    if (exists && !process.argv.includes("--refresh-demo-images")) continue;
    if (exists && !exists.isDemo) continue;
    const size = sizes[p.size];
    // صورة الخامة بنسبة أبعاد البلاطة الحقيقية
    const long = 1024;
    const ratio = size.widthCm / size.lengthCm;
    const tw = Math.max(64, Math.round(ratio <= 1 ? long * ratio : long));
    const th = Math.max(64, Math.round(ratio <= 1 ? long : long / ratio));
    const tex = await renderTexture(p.tex, tw, th);
    const texImg = await saveProductImage(tex, { folder: "products", texture: true });
    // صورة «كتالوج» تعرض عدة بلاطات مع فواصل
    const cols = ratio < 0.4 ? 5 : 3, rows = ratio < 0.4 ? 1 : 3;
    const cw = Math.round(1200 / cols), ch = Math.round(cw / ratio);
    const tileBuf = await sharp(tex).resize(cw - 6, ch - 6).toBuffer();
    const comps = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) comps.push({ input: tileBuf, left: c * cw + 3, top: r * ch + 3 });
    const catalog = await sharp({ create: { width: cols * cw, height: rows * ch, channels: 3, background: "#d9d6d0" } }).composite(comps).jpeg({ quality: 88 }).toBuffer();
    const catImg = await saveProductImage(catalog, { folder: "products" });

    if (exists) {
      const old = await prisma.productImage.findMany({ where: { productId: exists.id } });
      for (const i of old) for (const k of [i.originalPath, i.previewPath, i.thumbPath]) await storage().remove(k).catch(() => {});
      await prisma.productImage.deleteMany({ where: { productId: exists.id } });
      await prisma.productImage.createMany({ data: [ { productId: exists.id, kind: "CATALOG", sortOrder: 0, ...catImg }, { productId: exists.id, kind: "TEXTURE", sortOrder: 1, ...texImg } ] });
      console.log("  ↻", p.name);
      continue;
    }
    await prisma.product.create({
      data: {
        name: p.name, sku: p.sku, refCode: `CG-${String(1000 + i)}`, brandId: brandIds[p.brand], sizeId: size.id,
        finishId: fin[p.finish], colorId: col[p.color], usages: p.usages, styleTags: p.styles, price: p.price,
        status: p.status ?? "AVAILABLE", tilesPerBox: p.tilesPerBox,
        sqmPerBox: p.tilesPerBox ? Math.round(p.tilesPerBox * size.widthCm * size.lengthCm) / 10000 : null,
        featured: !!p.featured, isDemo: true, views: Math.floor(Math.random() * 120), thicknessMm: 9,
        description: "صنف تجريبي بخامة مولّدة آليًا لاختبار المنصة. ليس منتجًا حقيقيًا.",
        categories: { create: p.cats.map((c) => ({ categoryId: cats[c] })) },
        images: { create: [ { kind: "CATALOG", sortOrder: 0, ...catImg }, { kind: "TEXTURE", sortOrder: 1, ...texImg } ] },
      },
    });
    console.log("  ✓", p.name);
  }
}

main().then(() => prisma.$disconnect()).catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
