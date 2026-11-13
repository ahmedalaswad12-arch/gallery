import { prisma } from "./db";
import { saveProductImage, ALLOWED_IMAGE_TYPES } from "./images";
import type { ImageKind } from "@prisma/client";

// ليست server action — تُستدعى فقط بعد التحقق من الصلاحية
export async function attachImages(productId: string, files: File[], kind: ImageKind) {
  let order = await prisma.productImage.count({ where: { productId } });
  for (const f of files) {
    if (!f || typeof f === "string" || f.size === 0) continue;
    if (!ALLOWED_IMAGE_TYPES.includes(f.type) && !/\.(jpe?g|png|webp|heic|avif)$/i.test(f.name)) throw new Error(`نوع ملف غير مدعوم: ${f.name}`);
    if (f.size > 40 * 1024 * 1024) throw new Error(`الملف ${f.name} أكبر من 40MB`);
    const saved = await saveProductImage(Buffer.from(await f.arrayBuffer()), { folder: "products", texture: kind === "TEXTURE" });
    await prisma.productImage.create({ data: { productId, kind, sortOrder: order++, ...saved } });
  }
}

