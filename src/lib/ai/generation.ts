import sharp from "sharp";
import { renderBathroom, loadTex } from "./bathroom-render";

/**
 * واجهة موحدة لمزودي توليد تصاميم الحمامات — قابلة للتبديل عبر IMAGE_GEN_PROVIDER.
 * كل المزودين يستلمون صور خامات الأصناف الحقيقية، ويُمنع عليهم اختراع خامات أخرى.
 * قائمة المواد (BOM) تُبنى دائمًا من قاعدة البيانات وليس من مخرجات النموذج.
 */
export type GenMaterial = { role: "floor" | "wallMain" | "wallFeature" | "shower"; name: string; sku: string; sizeLabel: string; widthCm: number; lengthCm: number; texture: Buffer; isWood: boolean };
export type GenInput = { photo: Buffer | null; style: string; stylePrompt: string; colors: string[]; materials: GenMaterial[]; room: { length: number; width: number; height: number } };
export interface ImageGenProvider {
  name: string;
  isGenerativeAI: boolean;
  generate(input: GenInput): Promise<Buffer>;
}

const ROLE_AR: Record<GenMaterial["role"], string> = { floor: "floor", wallMain: "main walls", wallFeature: "feature wall behind the vanity", shower: "shower walls" };

export const localRenderer: ImageGenProvider = {
  name: "local-render",
  isGenerativeAI: false,
  async generate(input) {
    const get = (r: GenMaterial["role"]) => input.materials.find((m) => m.role === r) ?? input.materials.find((m) => m.role === "wallMain") ?? input.materials[0];
    const tex = async (m: GenMaterial, brick = false) => loadTex(m.texture, m.widthCm, m.lengthCm, brick ? "brick" : "grid");
    const floor = get("floor");
    return renderBathroom({
      style: input.style,
      floor: await tex(floor, floor.isWood),
      back: await tex(get("wallFeature")),
      side: await tex(get("wallMain")),
      shower: await tex(get("shower")),
      room: input.room,
    });
  },
};

export const openaiProvider: ImageGenProvider = {
  name: "openai",
  isGenerativeAI: true,
  async generate(input) {
    const key = process.env.OPENAI_API_KEY;
    if (!key) throw new Error("OpenAI غير مهيأ");
    const fd = new FormData();
    fd.set("model", process.env.OPENAI_IMAGE_MODEL || "gpt-image-1");
    fd.set("size", "1536x1024");
    fd.set("quality", "medium");
    fd.set("n", "1");
    const imgs: Buffer[] = [];
    if (input.photo) imgs.push(await sharp(input.photo).resize(1536, 1536, { fit: "inside" }).png().toBuffer());
    for (const m of input.materials) imgs.push(await sharp(m.texture).resize(768, 768, { fit: "inside" }).png().toBuffer());
    imgs.forEach((b, i) => fd.append("image[]", new Blob([new Uint8Array(b)], { type: "image/png" }), `img${i}.png`));
    const offset = input.photo ? 2 : 1;
    const matLines = input.materials
      .map((m, i) => `- Image ${i + offset}: the EXACT tile for the ${ROLE_AR[m.role]} (product ${m.sku}, tile size ${m.widthCm}x${m.lengthCm} cm). Reproduce its exact color, veining/pattern and finish at the correct real-world scale.`)
      .join("\n");
    const prompt = `${input.photo ? "Image 1 is the customer's current bathroom. Redesign THIS bathroom keeping its room geometry, camera angle, window and door positions." : "Create a photorealistic bathroom interior photo."}
Style: ${input.stylePrompt}. Preferred palette: ${input.colors.join(", ") || "neutral"}.
Room approx ${input.room.length}m x ${input.room.width}m, ceiling ${input.room.height}m.
Tile materials (MANDATORY — use ONLY these tiles for floor and walls, do not invent, recolor or substitute any tile material):
${matLines}
Fixtures (vanity, mirror, toilet, shower glass, lighting) may be chosen to match the style. Photorealistic, natural lighting, no text, no watermark.`;
    fd.set("prompt", prompt);
    const r = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: fd });
    const j = await r.json();
    if (!r.ok) throw new Error(`OpenAI: ${j.error?.message ?? r.status}`);
    return Buffer.from(j.data[0].b64_json, "base64");
  },
};

export function getImageGenProvider(): ImageGenProvider {
  if (process.env.IMAGE_GEN_PROVIDER === "openai" && process.env.OPENAI_API_KEY) return openaiProvider;
  return localRenderer;
}
