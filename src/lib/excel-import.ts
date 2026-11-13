import ExcelJS from "exceljs";
import { prisma } from "./db";
import type { ProductStatus } from "@prisma/client";

export const TEMPLATE_COLUMNS = [
  ["brand", "الشركة *"],
  ["sku", "رقم الصنف *"],
  ["refCode", "الكود المرجعي"],
  ["name", "اسم الصنف *"],
  ["nameEn", "الاسم بالإنجليزية"],
  ["size", "المقاس سم * (مثال 60×120)"],
  ["usages", "الاستخدام (أرضيات، جدران، خارجي، حمامات، مطابخ)"],
  ["categories", "التصنيف"],
  ["finish", "التشطيب"],
  ["color", "اللون"],
  ["price", "سعر المتر"],
  ["status", "الحالة (متوفر/غير متوفر/حسب الطلب)"],
  ["tilesPerBox", "بلاطات الكرتون"],
  ["sqmPerBox", "م² الكرتون"],
  ["thicknessMm", "السماكة مم"],
  ["styles", "الأنماط (مودرن، كلاسيك، فندقي فاخر، رخام طبيعي، Minimalist، دافئ)"],
  ["description", "الوصف"],
] as const;

const USAGE_MAP: Record<string, string> = {
  "أرضيات": "floor", "أرضية": "floor", floor: "floor", "جدران": "wall", "جدار": "wall", wall: "wall",
  "خارجي": "outdoor", outdoor: "outdoor", "حمامات": "bathroom", "حمام": "bathroom", bathroom: "bathroom",
  "مطابخ": "kitchen", "مطبخ": "kitchen", kitchen: "kitchen",
};
const STYLE_MAP: Record<string, string> = {
  "مودرن": "modern", modern: "modern", "كلاسيك": "classic", classic: "classic", "فندقي فاخر": "luxury", "فاخر": "luxury", luxury: "luxury",
  "رخام طبيعي": "marble", "رخام": "marble", marble: "marble", minimalist: "minimal", minimal: "minimal", "دافئ": "warm", warm: "warm",
};
const STATUS_MAP: Record<string, ProductStatus> = {
  "متوفر": "AVAILABLE", available: "AVAILABLE", "غير متوفر": "OUT_OF_STOCK", "out of stock": "OUT_OF_STOCK", "حسب الطلب": "ON_ORDER", "on order": "ON_ORDER",
};

export async function buildTemplate() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("الأصناف", { views: [{ rightToLeft: true, state: "frozen", ySplit: 1 }] });
  ws.columns = TEMPLATE_COLUMNS.map(([key, header]) => ({ key, header, width: Math.max(14, header.length + 2) }));
  ws.getRow(1).font = { bold: true };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFE9DF" } };
  ws.addRow({ brand: "(اسم الشركة كما هو في لوحة الإدارة)", sku: "ABC-123", refCode: "CG-001", name: "مثال: رخام كرارا لامع", size: "60×120", usages: "أرضيات، جدران", categories: "مظهر رخامي", finish: "لامع", color: "أبيض", price: 85, status: "متوفر", tilesPerBox: 2, styles: "فندقي فاخر، رخام طبيعي" });
  const brands = await prisma.brand.findMany({ select: { name: true } });
  const ref = wb.addWorksheet("مرجع", { views: [{ rightToLeft: true }] });
  ref.addRow(["الشركات المسجلة"]);
  brands.forEach((b) => ref.addRow([b.name]));
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export type ImportRowResult = { row: number; sku: string; name: string; action: "create" | "update" | "error"; message?: string };

function cellText(v: ExcelJS.CellValue): string {
  if (v == null) return "";
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
    if ("text" in v) return String(v.text);
    if ("result" in v) return String(v.result ?? "");
  }
  return String(v).trim();
}

const splitList = (s: string) => s.split(/[,،;\n]/).map((x) => x.trim()).filter(Boolean);

export async function importProducts(buf: Buffer, commit: boolean): Promise<ImportRowResult[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  const ws = wb.worksheets[0];
  if (!ws) throw new Error("الملف فارغ");
  // ربط الأعمدة بالعناوين (يقبل العناوين العربية أو المفاتيح الإنجليزية)
  const header = ws.getRow(1);
  const colIndex: Record<string, number> = {};
  header.eachCell((cell, col) => {
    const h = cellText(cell.value).replace("*", "").trim();
    for (const [key, label] of TEMPLATE_COLUMNS) {
      if (h === key || label.replace("*", "").trim().startsWith(h) || h.startsWith(label.split(" (")[0].replace("*", "").trim())) colIndex[key] ??= col;
    }
  });
  if (!colIndex.sku || !colIndex.brand || !colIndex.name || !colIndex.size) throw new Error("الأعمدة الإلزامية غير موجودة: الشركة، رقم الصنف، اسم الصنف، المقاس. استخدم القالب.");

  const brands = await prisma.brand.findMany();
  const results: ImportRowResult[] = [];
  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const get = (k: string) => (colIndex[k] ? cellText(row.getCell(colIndex[k]).value) : "");
    const sku = get("sku"), name = get("name"), brandName = get("brand");
    if (!sku && !name) continue;
    if (sku === "ABC-123") continue; // صف المثال
    const res: ImportRowResult = { row: r, sku, name, action: "create" };
    try {
      if (!sku || !name || !brandName) throw new Error("حقل إلزامي فارغ");
      const brand = brands.find((b) => [b.name, b.nameEn, b.slug].some((x) => x && x.trim().toLowerCase() === brandName.toLowerCase()));
      if (!brand) throw new Error(`الشركة «${brandName}» غير مسجلة — أضفها أولًا من صفحة الشركات`);
      const m = get("size").replace(/\s/g, "").match(/^(\d+(?:[.,]\d+)?)[x×*X](\d+(?:[.,]\d+)?)$/);
      if (!m) throw new Error(`مقاس غير مفهوم: «${get("size")}» — اكتبه مثل 60×120`);
      const w = Number(m[1].replace(",", ".")), l = Number(m[2].replace(",", "."));
      const usages = [...new Set(splitList(get("usages")).map((u) => USAGE_MAP[u.toLowerCase()]).filter(Boolean))];
      const styles = [...new Set(splitList(get("styles")).map((u) => STYLE_MAP[u.toLowerCase()]).filter(Boolean))];
      const statusTxt = get("status").toLowerCase();
      const status = statusTxt ? STATUS_MAP[statusTxt] : "AVAILABLE";
      if (!status) throw new Error(`حالة غير معروفة: ${statusTxt}`);
      const n = (k: string) => { const v = get(k).replace(",", "."); return v && Number.isFinite(Number(v)) ? Number(v) : null; };
      const existing = await prisma.product.findUnique({ where: { brandId_sku: { brandId: brand.id, sku } } });
      res.action = existing ? "update" : "create";
      if (commit) {
        const label = `${w}×${l}`;
        const size = await prisma.tileSize.upsert({ where: { label }, create: { label, widthCm: w, lengthCm: l }, update: {} });
        const finishName = get("finish"), colorName = get("color");
        const finish = finishName ? await prisma.finish.upsert({ where: { name: finishName }, create: { name: finishName, sheen: /لامع|polish|gloss/i.test(finishName) ? "glossy" : "matte" }, update: {} }) : null;
        const color = colorName ? await prisma.color.upsert({ where: { name: colorName }, create: { name: colorName }, update: {} }) : null;
        const catIds: string[] = [];
        for (const c of splitList(get("categories"))) {
          const found = await prisma.category.findFirst({ where: { OR: [{ name: c }, { nameEn: c }] } });
          catIds.push((found ?? (await prisma.category.create({ data: { name: c, slug: `cat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}` } }))).id);
        }
        const tilesPerBox = n("tilesPerBox");
        const data = {
          name, nameEn: get("nameEn") || null, refCode: get("refCode") || null, description: get("description") || null,
          sizeId: size.id, finishId: finish?.id ?? null, colorId: color?.id ?? null, usages, styleTags: styles,
          price: n("price"), status, tilesPerBox: tilesPerBox ? Math.round(tilesPerBox) : null,
          sqmPerBox: n("sqmPerBox") ?? (tilesPerBox ? Math.round(tilesPerBox * w * l) / 10000 : null), thicknessMm: n("thicknessMm"),
        };
        if (existing) {
          await prisma.product.update({ where: { id: existing.id }, data: { ...data, ...(catIds.length ? { categories: { deleteMany: {}, create: catIds.map((categoryId) => ({ categoryId })) } } : {}) } });
        } else {
          await prisma.product.create({ data: { ...data, sku, brandId: brand.id, categories: { create: catIds.map((categoryId) => ({ categoryId })) } } });
        }
      }
    } catch (e) {
      res.action = "error";
      res.message = (e as Error).message;
    }
    results.push(res);
  }
  return results;
}
