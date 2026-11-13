import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { storage } from "./storage";

export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "image/avif"];

/**
 * يحفظ صورة منتج: الأصل كما هو (دون أي تعديل) + نسخة معاينة + مصغّرة.
 * صورة الخامة (TEXTURE) تُحفظ معاينتها بدقة أعلى (2048) لأنها تُستخدم في المحاكاة.
 */
export async function saveProductImage(buf: Buffer, opts: { folder: string; texture?: boolean; originalName?: string }) {
  const id = randomUUID();
  const meta = await sharp(buf, { failOn: "error" }).metadata();
  if (!meta.width || !meta.height) throw new Error("ملف صورة غير صالح");
  const ext = (meta.format === "jpeg" ? "jpg" : meta.format) ?? "bin";
  const originalPath = `public/${opts.folder}/${id}/original.${ext}`;
  const previewPath = `public/${opts.folder}/${id}/preview.webp`;
  const thumbPath = `public/${opts.folder}/${id}/thumb.webp`;
  const previewMax = opts.texture ? 2048 : 1600;
  const preview = await sharp(buf).rotate().resize(previewMax, previewMax, { fit: "inside", withoutEnlargement: true }).webp({ quality: opts.texture ? 92 : 84 }).toBuffer();
  const thumb = await sharp(buf).rotate().resize(480, 480, { fit: "cover" }).webp({ quality: 78 }).toBuffer();
  const s = storage();
  await s.put(originalPath, buf, `image/${meta.format}`);
  await s.put(previewPath, preview, "image/webp");
  await s.put(thumbPath, thumb, "image/webp");
  return { originalPath, previewPath, thumbPath, width: meta.width, height: meta.height };
}

/** شعار شركة: يُحفظ كـ PNG/SVG بخلفية شفافة */
export async function saveLogo(buf: Buffer, mime: string) {
  const id = randomUUID();
  if (mime === "image/svg+xml") {
    const txt = buf.toString("utf8");
    if (/<script|on\w+=|javascript:/i.test(txt)) throw new Error("ملف SVG غير آمن");
    const key = `public/logos/${id}.svg`;
    await storage().put(key, buf, mime);
    return key;
  }
  const out = await sharp(buf).resize(600, 240, { fit: "inside", withoutEnlargement: true }).png().toBuffer();
  const key = `public/logos/${id}.png`;
  await storage().put(key, out, "image/png");
  return key;
}

/**
 * صورة عميل: نعيد ترميزها (يحذف بيانات EXIF والموقع الجغرافي) ونصغّرها إلى 2048 كحد أقصى.
 */
export async function saveCustomerPhoto(buf: Buffer, sessionId: string) {
  const id = randomUUID();
  const img = sharp(buf, { failOn: "error" }).rotate().resize(2048, 2048, { fit: "inside", withoutEnlargement: true });
  const out = await img.jpeg({ quality: 90, mozjpeg: true }).toBuffer({ resolveWithObject: true });
  const key = `private/uploads/${sessionId}/${id}.jpg`;
  await storage().put(key, out.data, "image/jpeg");
  return { key, width: out.info.width, height: out.info.height };
}

export async function saveDesignImage(buf: Buffer, sessionId: string) {
  const id = randomUUID();
  const out = await sharp(buf).resize(2400, 2400, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
  const key = `private/designs/${sessionId}/${id}.jpg`;
  await storage().put(key, out, "image/jpeg");
  return key;
}
