// أداة اختبار للتعرف على الأرضية: tsx scripts/seg-test.ts input.jpg out.png
import fs from "node:fs";
import sharp from "sharp";
import { localProvider } from "../src/lib/ai/segmentation";

(async () => {
  const [inp, out] = process.argv.slice(2);
  const buf = fs.readFileSync(inp);
  const m = await sharp(buf).metadata();
  const t = Date.now();
  const r = await localProvider.segmentFloor(buf, m.width!, m.height!);
  const tint = await sharp(r.mask).resize(m.width, m.height).toColourspace("b-w").raw().toBuffer();
  const rgb = await sharp(buf).removeAlpha().raw().toBuffer();
  for (let i = 0; i < tint.length; i++) if (tint[i] > 127) { rgb[i * 3] = Math.min(255, rgb[i * 3] * 0.5 + 120); rgb[i * 3 + 1] *= 0.5; rgb[i * 3 + 2] *= 0.5; }
  await sharp(rgb, { raw: { width: m.width!, height: m.height!, channels: 3 } }).resize(800).png().toFile(out);
  console.log({ ms: Date.now() - t, topY: Math.round(r.topY), vpX: Math.round(r.vpX), conf: r.confidence });
})();
