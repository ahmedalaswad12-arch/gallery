import { prisma } from "./db";
import { productInclude, toDTO, type ProductDTO } from "./products";
import { computeQuantity, round2 } from "./quantity";
import { storage } from "./storage";

export const STYLES = {
  modern: { label: "مودرن", prompt: "modern contemporary bathroom, clean lines, wall-hung vanity, matte black or brushed fixtures, LED strip lighting", colors: ["رمادي", "أبيض", "أسود"] },
  classic: { label: "كلاسيك", prompt: "classic elegant bathroom, framed mirror, furniture-style vanity, warm brass fixtures, wainscoting feel", colors: ["كريمي", "بيج", "ذهبي"] },
  luxury: { label: "فندقي فاخر", prompt: "luxury five-star hotel bathroom, dramatic lighting, large format tiles, gold accents, walk-in rain shower", colors: ["أسود", "ذهبي", "أبيض"] },
  marble: { label: "رخام طبيعي", prompt: "natural marble bathroom, book-matched marble look, bright soft light, polished chrome", colors: ["أبيض", "رمادي", "كريمي"] },
  minimal: { label: "Minimalist", prompt: "minimalist bathroom, seamless surfaces, hidden storage, very few objects, soft diffuse light", colors: ["أبيض", "رمادي", "بيج"] },
  warm: { label: "تصميم دافئ", prompt: "warm cozy spa bathroom, wood tones, warm 2700K lighting, plants, natural textures", colors: ["بيج", "بني", "كريمي"] },
} as const;
export type StyleKey = keyof typeof STYLES;
export type Role = "floor" | "wallMain" | "wallFeature" | "shower";
export const ROLE_LABEL: Record<Role, string> = { floor: "الأرضية", wallMain: "الجدران الرئيسية", wallFeature: "الجدار المميز (خلف المغسلة)", shower: "جدران الدش" };

export type Room = { length: number; width: number; height: number };

/** مساحات الاستخدام التقديرية لكل دور */
export function roleAreas(room: Room, has: Partial<Record<Role, boolean>>) {
  const { length: L, width: W, height: H } = room;
  const floor = L * W;
  const door = 0.9 * 2.1;
  const totalWalls = Math.max(0, 2 * (L + W) * H - door);
  const shower = has.shower ? Math.min(totalWalls * 0.4, 2 * 1.0 * H) : 0; // ركن دش 1م × 1م بجدارين
  const feature = has.wallFeature ? Math.min(W * H, totalWalls - shower) : 0;
  const main = Math.max(0, totalWalls - shower - feature);
  return { floor: round2(floor), wallMain: round2(main), wallFeature: round2(feature), shower: round2(shower) };
}

const isFloor = (p: { usages: string[] }) => p.usages.includes("floor");
const isWall = (p: { usages: string[] }) => p.usages.some((u) => u === "wall" || u === "bathroom");

/** اختيار تلقائي من أصناف المعرض الحقيقية حسب النمط والألوان (لا يخترع أي صنف) */
export async function autoPick(style: StyleKey, colors: string[], role: Role, exclude: string[] = []): Promise<ProductDTO | null> {
  const rows = await prisma.product.findMany({
    where: { published: true, brand: { contracted: true }, images: { some: { kind: "TEXTURE" } }, id: { notIn: exclude } },
    include: productInclude,
  });
  const cands = rows.map(toDTO).filter((p) => (role === "floor" ? isFloor(p) : isWall(p)));
  if (!cands.length) return null;
  const score = (p: ProductDTO) =>
    (p.styleTags.includes(style) ? 4 : 0) +
    (p.color && colors.includes(p.color.name) ? 3 : 0) +
    (p.status === "AVAILABLE" ? 1.5 : p.status === "ON_ORDER" ? 0.5 : -3) +
    (role === "shower" && p.finish?.sheen !== "glossy" ? 0.5 : 0) +
    (role === "floor" && p.finish?.sheen === "glossy" ? -0.5 : 0) +
    (role === "wallFeature" && p.categories.some((c) => c.slug === "marble-look" || c.slug === "decor") ? 1 : 0);
  return cands.sort((a, b) => score(b) - score(a))[0];
}

export async function loadTexture(p: ProductDTO) {
  const row = await prisma.productImage.findFirst({ where: { productId: p.id, kind: "TEXTURE" } });
  const fallback = row ?? (await prisma.productImage.findFirst({ where: { productId: p.id }, orderBy: { sortOrder: "asc" } }));
  if (!fallback) throw new Error(`لا توجد صورة للصنف ${p.sku}`);
  const buf = await storage().get(fallback.previewPath);
  if (!buf) throw new Error(`صورة الصنف ${p.sku} غير متاحة`);
  return buf;
}

export function bomLine(p: ProductDTO, role: Role, area: number, wastePercent: number) {
  const q = computeQuantity({ baseSqm: area, tileWidthCm: p.size.widthCm, tileLengthCm: p.size.lengthCm, wastePercent, tilesPerBox: p.tilesPerBox, sqmPerBox: p.sqmPerBox });
  return { productId: p.id, role, roleLabel: ROLE_LABEL[role], areaSqm: q.baseSqm, totalSqm: q.totalSqm, tiles: q.tiles, boxes: q.boxes };
}
