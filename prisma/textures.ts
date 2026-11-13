// مولّد خامات إجرائية للبيانات التجريبية فقط (ليست منتجات حقيقية)
import sharp from "sharp";

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Noise {
  private p = new Uint8Array(512);
  constructor(seed: number) {
    const r = mulberry32(seed);
    const perm = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [perm[i], perm[j]] = [perm[j], perm[i]];
    }
    for (let i = 0; i < 512; i++) this.p[i] = perm[i & 255];
  }
  private grad(h: number, x: number, y: number) {
    const u = h & 1 ? x : -x;
    const v = h & 2 ? y : -y;
    return (h & 4 ? u + v : u - v) * 0.7;
  }
  noise(x: number, y: number) {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255;
    x -= Math.floor(x); y -= Math.floor(y);
    const fu = x * x * x * (x * (x * 6 - 15) + 10), fv = y * y * y * (y * (y * 6 - 15) + 10);
    const p = this.p;
    const a = p[X] + Y, b = p[X + 1] + Y;
    const l1 = this.grad(p[a], x, y) + fu * (this.grad(p[b], x - 1, y) - this.grad(p[a], x, y));
    const l2 = this.grad(p[a + 1], x, y - 1) + fu * (this.grad(p[b + 1], x - 1, y - 1) - this.grad(p[a + 1], x, y - 1));
    return l1 + fv * (l2 - l1);
  }
  fbm(x: number, y: number, oct = 5) {
    let s = 0, a = 0.5, f = 1;
    for (let i = 0; i < oct; i++) { s += a * this.noise(x * f, y * f); f *= 2; a *= 0.5; }
    return s;
  }
}

type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

export type TextureSpec =
  | { type: "marble"; base: string; vein: string; vein2?: string; scale?: number; sharp?: number; seed: number }
  | { type: "wood"; light: string; dark: string; seed: number }
  | { type: "concrete"; base: string; seed: number }
  | { type: "travertine"; base: string; dark: string; seed: number }
  | { type: "terrazzo"; base: string; chips: string[]; seed: number }
  | { type: "slate"; base: string; dark: string; seed: number }
  | { type: "plain"; base: string; seed: number; bevel?: boolean; variation?: number };

export async function renderTexture(spec: TextureSpec, w: number, h: number): Promise<Buffer> {
  const n = new Noise(spec.seed);
  const n2 = new Noise(spec.seed + 99);
  const buf = Buffer.alloc(w * h * 3);
  const rnd = mulberry32(spec.seed + 7);
  const chips: { x: number; y: number; r: number; c: RGB }[] = [];
  if (spec.type === "terrazzo") {
    const count = Math.floor((w * h) / 900);
    for (let i = 0; i < count; i++)
      chips.push({ x: rnd() * w, y: rnd() * h, r: 2 + rnd() * rnd() * 14, c: hex(spec.chips[Math.floor(rnd() * spec.chips.length)]) });
  }
  const S = Math.max(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / S, v = y / S;
      let c: RGB;
      switch (spec.type) {
        case "marble": {
          const sc = spec.scale ?? 3;
          const t = n.fbm(u * sc, v * sc, 6);
          const line = Math.abs(Math.sin((u * 2.2 + v * 4.1) * Math.PI * 1.3 + t * 9));
          const vein = Math.pow(1 - line, spec.sharp ?? 14);
          const t2 = n2.fbm(u * sc * 2.4 + 5, v * sc * 2.4, 5);
          const line2 = Math.abs(Math.sin((u * 5 - v * 2) * Math.PI + t2 * 12));
          const vein2 = Math.pow(1 - line2, 30) * 0.6;
          const cloud = n.fbm(u * 1.5 + 10, v * 1.5, 4) * 0.08;
          c = mix(hex(spec.base), hex(spec.vein), clamp(vein * 0.9));
          c = mix(c, hex(spec.vein2 ?? spec.vein), clamp(vein2));
          c = [c[0] * (1 + cloud), c[1] * (1 + cloud), c[2] * (1 + cloud)];
          break;
        }
        case "wood": {
          const warp = n.fbm(u * 3, v * 0.8, 4);
          const rings = Math.sin((u * 40 + warp * 3.5) * Math.PI) * 0.5 + 0.5;
          const grain = n2.fbm(u * 140, v * 1.2, 3) * 0.5 + 0.5;
          const t = clamp(rings * 0.55 + grain * 0.45);
          c = mix(hex(spec.light), hex(spec.dark), t);
          const knot = n.noise(u * 8, v * 2) > 0.42 ? 0.85 : 1;
          c = [c[0] * knot, c[1] * knot, c[2] * knot];
          break;
        }
        case "concrete": {
          const t = n.fbm(u * 4, v * 4, 6) * 0.5;
          const speck = n2.noise(u * 300, v * 300) > 0.45 ? -18 : 0;
          const b = hex(spec.base);
          c = [b[0] * (1 + t * 0.35) + speck, b[1] * (1 + t * 0.35) + speck, b[2] * (1 + t * 0.35) + speck];
          break;
        }
        case "travertine": {
          const band = n.fbm(u * 1.5, v * 18, 5);
          const t = clamp(band * 1.2 + 0.4);
          c = mix(hex(spec.base), hex(spec.dark), t * 0.6);
          const pit = n2.noise(u * 90, v * 220);
          if (pit > 0.48) c = mix(c, hex(spec.dark), 0.5);
          break;
        }
        case "terrazzo": {
          const t = n.fbm(u * 6, v * 6, 4) * 0.06;
          const b = hex(spec.base);
          c = [b[0] * (1 + t), b[1] * (1 + t), b[2] * (1 + t)];
          break;
        }
        case "slate": {
          const t = n.fbm(u * 2, v * 6, 6);
          const cleft = n2.fbm(u * 20, v * 5, 3);
          c = mix(hex(spec.base), hex(spec.dark), clamp(t + 0.5 + cleft * 0.4));
          break;
        }
        case "plain": {
          const t = n.fbm(u * 3, v * 3, 5) * (spec.variation ?? 0.05);
          const b = hex(spec.base);
          c = [b[0] * (1 + t), b[1] * (1 + t), b[2] * (1 + t)];
          if (spec.bevel) {
            const e = Math.min(x, y, w - 1 - x, h - 1 - y) / (S * 0.04);
            const k = e < 1 ? 0.82 + 0.18 * e : 1;
            c = [c[0] * k, c[1] * k, c[2] * k];
          }
          break;
        }
      }
      const i = (y * w + x) * 3;
      buf[i] = clamp(c[0], 0, 255);
      buf[i + 1] = clamp(c[1], 0, 255);
      buf[i + 2] = clamp(c[2], 0, 255);
    }
  }
  if (spec.type === "terrazzo") {
    for (const ch of chips) {
      const r2 = ch.r * ch.r;
      for (let y = Math.max(0, Math.floor(ch.y - ch.r)); y < Math.min(h, ch.y + ch.r); y++)
        for (let x = Math.max(0, Math.floor(ch.x - ch.r)); x < Math.min(w, ch.x + ch.r); x++) {
          const dx = x - ch.x, dy = (y - ch.y) * 1.3;
          if (dx * dx + dy * dy + n.noise(x * 0.3, y * 0.3) * r2 * 0.8 < r2) {
            const i = (y * w + x) * 3;
            buf[i] = ch.c[0]; buf[i + 1] = ch.c[1]; buf[i + 2] = ch.c[2];
          }
        }
    }
  }
  return sharp(buf, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: 92 }).toBuffer();
}

export function logoSvg(text: string, sub: string, color: string) {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="480" height="160" viewBox="0 0 480 160">
  <rect x="4" y="4" width="472" height="152" rx="20" fill="none" stroke="${color}" stroke-width="4" stroke-dasharray="10 8"/>
  <text x="240" y="78" text-anchor="middle" font-family="Tahoma, Arial, sans-serif" font-size="40" font-weight="700" fill="${color}">${text}</text>
  <text x="240" y="122" text-anchor="middle" font-family="Tahoma, Arial, sans-serif" font-size="22" fill="${color}" opacity="0.75">${sub}</text>
</svg>`);
}
