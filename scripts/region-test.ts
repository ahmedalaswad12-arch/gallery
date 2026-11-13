// اختبار تجزئة سطح داخل مضلع: tsx scripts/region-test.ts input.jpg out.png x0,y0,x1,y1,...
import fs from "node:fs";
import sharp from "sharp";
import { segmentRegion } from "../src/lib/ai/segmentation";
(async () => {
  const [inp, out, pts] = process.argv.slice(2);
  const buf = fs.readFileSync(inp);
  const m = await sharp(buf).metadata();
  const nums = pts.split(",").map(Number);
  const poly: [number, number][] = [];
  for (let i = 0; i < nums.length; i += 2) poly.push([nums[i], nums[i + 1]]);
  const mask = await segmentRegion(buf, m.width!, m.height!, poly);
  const t = await sharp(mask).extractChannel(0).raw().toBuffer();
  const rgb = await sharp(buf).removeAlpha().raw().toBuffer();
  for (let i = 0; i < t.length; i++) if (t[i] > 127) { rgb[i * 3] = Math.min(255, rgb[i * 3] * 0.5 + 120); rgb[i * 3 + 1] *= 0.5; rgb[i * 3 + 2] *= 0.5; }
  await sharp(rgb, { raw: { width: m.width!, height: m.height!, channels: 3 } }).resize(700).png().toFile(out);
})();
