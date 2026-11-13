import type { ProductDTO } from "./products";
import { computeQuantity } from "./quantity";
import type { CartItem } from "./cart";

export function makeCartItem(
  p: ProductDTO,
  o: { usage: "floor" | "wall"; baseSqm: number; wastePercent: number; notes?: string; source: CartItem["source"] },
): Omit<CartItem, "key"> {
  const q = computeQuantity({
    baseSqm: o.baseSqm,
    tileWidthCm: p.size.widthCm,
    tileLengthCm: p.size.lengthCm,
    wastePercent: o.wastePercent,
    tilesPerBox: p.tilesPerBox,
    sqmPerBox: p.sqmPerBox,
  });
  return {
    productId: p.id,
    name: p.name,
    brandName: p.brand.name,
    sku: p.sku,
    sizeLabel: p.size.label,
    widthCm: p.size.widthCm,
    lengthCm: p.size.lengthCm,
    thumb: p.thumb,
    usage: o.usage,
    baseSqm: q.baseSqm,
    wastePercent: q.wastePercent,
    wasteSqm: q.wasteSqm,
    totalSqm: q.totalSqm,
    tiles: q.tiles,
    boxes: q.boxes,
    tilesPerBox: p.tilesPerBox,
    sqmPerBox: p.sqmPerBox,
    price: p.price,
    notes: o.notes ?? "",
    source: o.source,
  };
}
