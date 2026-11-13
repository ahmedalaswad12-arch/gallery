import sharp from "sharp";

/**
 * مُصيِّر محلي لتصور حمّام (بدون ذكاء اصطناعي توليدي):
 * غرفة بمنظور نقطة واحدة تُكسى بخامات الأصناف الحقيقية (بنفس مقاساتها الفعلية)،
 * مع إضاءة وظلال زوايا وأدوات صحية مبسطة حسب النمط. يُستخدم عند عدم تهيئة مزود توليد صور،
 * ويضمن أن كل خامة في الصورة مطابقة 100% لصنف موجود في قاعدة البيانات.
 */

type Tex = { data: Buffer; w: number; h: number; tileW: number; tileH: number; pattern: "grid" | "brick" };
type Quad = [[number, number], [number, number], [number, number], [number, number]];

export type RenderSurface = { quad: Quad; planeW: number; planeH: number; tex: Tex; split?: { at: number; tex: Tex } };

function squareToQuad(q: Quad) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  let g = 0, h = 0;
  if (Math.abs(dx3) > 1e-9 || Math.abs(dy3) > 1e-9) {
    const den = dx1 * dy2 - dx2 * dy1;
    g = (dx3 * dy2 - dx2 * dy3) / den;
    h = (dx1 * dy3 - dx3 * dy1) / den;
  }
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
}
function invert3(m: number[]) {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const k = 1 / (a * A + b * B + c * C);
  return [A * k, -(b * i - c * h) * k, (b * f - c * e) * k, B * k, (a * i - c * g) * k, -(a * f - c * d) * k, C * k, -(a * h - b * g) * k, (a * e - b * d) * k];
}

export async function loadTex(buf: Buffer, tileWcm: number, tileHcm: number, pattern: "grid" | "brick" = "grid"): Promise<Tex> {
  const { data, info } = await sharp(buf).resize(512, 512, { fit: "inside" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height, tileW: tileWcm / 100, tileH: tileHcm / 100, pattern };
}

const STYLE_LIGHT: Record<string, { tint: [number, number, number]; ceiling: string; vanity: string; top: string; metal: string }> = {
  modern: { tint: [1, 1, 1.02], ceiling: "#efefec", vanity: "#5b4636", top: "#f2f1ee", metal: "#2b2b2b" },
  classic: { tint: [1.05, 1.0, 0.92], ceiling: "#f2ece0", vanity: "#efe6d4", top: "#e9dfcc", metal: "#b8955a" },
  luxury: { tint: [1.06, 1.0, 0.9], ceiling: "#2a2724", vanity: "#1d1c1b", top: "#ece6dc", metal: "#c9a961" },
  marble: { tint: [1.02, 1.01, 0.98], ceiling: "#f5f4f1", vanity: "#f4f2ee", top: "#e8e4dc", metal: "#a8a8a8" },
  minimal: { tint: [1, 1, 1.03], ceiling: "#f7f7f5", vanity: "#f5f5f3", top: "#ffffff", metal: "#d0d0d0" },
  warm: { tint: [1.08, 1.0, 0.88], ceiling: "#efe4d2", vanity: "#9a6d45", top: "#efe6d6", metal: "#a77a45" },
};

export async function renderBathroom(opts: {
  style: string;
  floor: Tex;
  back: Tex;
  backUpper?: Tex | null;
  side: Tex;
  shower: Tex;
  room: { length: number; width: number; height: number };
  W?: number;
  H?: number;
}): Promise<Buffer> {
  const W = opts.W ?? 1400, H = opts.H ?? 1000;
  const S = STYLE_LIGHT[opts.style] ?? STYLE_LIGHT.modern;
  const bx0 = W * 0.27, bx1 = W * 0.73, by0 = H * 0.12, by1 = H * 0.64;
  const { length: L, width: Wm, height: Hm } = opts.room;
  const surfaces: (RenderSurface & { name: string; Hinv: number[] })[] = [
    { name: "floor", quad: [[-W * 0.35, H * 1.18], [W * 1.35, H * 1.18], [bx1, by1], [bx0, by1]], planeW: Wm, planeH: L, tex: opts.floor },
    { name: "back", quad: [[bx0, by1], [bx1, by1], [bx1, by0], [bx0, by0]], planeW: Wm, planeH: Hm, tex: opts.back, split: opts.backUpper ? { at: Math.min(Hm - 0.3, 1.2), tex: opts.backUpper } : undefined },
    { name: "left", quad: [[-W * 0.35, H * 1.18], [bx0, by1], [bx0, by0], [-W * 0.35, -H * 0.42]], planeW: L, planeH: Hm, tex: opts.side },
    { name: "right", quad: [[bx1, by1], [W * 1.35, H * 1.18], [W * 1.35, -H * 0.42], [bx1, by0]], planeW: L, planeH: Hm, tex: opts.shower },
  ].map((s) => ({ ...s, Hinv: invert3(squareToQuad(s.quad as Quad)) }) as never);

  const out = Buffer.alloc(W * H * 3);
  const ceil = [parseInt(S.ceiling.slice(1, 3), 16), parseInt(S.ceiling.slice(3, 5), 16), parseInt(S.ceiling.slice(5, 7), 16)];
  const grout = [225, 221, 214];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 3;
      let col: number[] | null = null;
      for (const s of surfaces) {
        const m = s.Hinv;
        const X = m[0] * x + m[1] * y + m[2], Y = m[3] * x + m[4] * y + m[5], Z = m[6] * x + m[7] * y + m[8];
        const u = X / Z, v = Y / Z;
        if (Z <= 0 || u < 0 || u > 1 || v < 0 || v > 1) continue;
        const pu = u * s.planeW;
        let pv = v * s.planeH;
        let tex = s.tex;
        if (s.split && pv >= s.split.at) { tex = s.split.tex; pv -= s.split.at; }
        col = sampleTile(tex, pu, pv, grout);
        // إضاءة: تظليل الزوايا (ambient occlusion) + تدرج رأسي
        const edge = Math.min(u, 1 - u, v, 1 - v);
        let k = 0.78 + 0.22 * Math.min(1, edge * 6);
        if (s.name === "floor") k *= 0.82 + 0.18 * v;
        else k *= 0.9 + 0.1 * v;
        if (s.name === "back") k *= 1.04;
        col = [col[0] * k * S.tint[0], col[1] * k * S.tint[1], col[2] * k * S.tint[2]];
        break;
      }
      if (!col) {
        const k = 0.85 + 0.15 * (y / (H * 0.2));
        col = [ceil[0] * k, ceil[1] * k, ceil[2] * k];
      }
      // إضاءة سقفية دافئة في منتصف الصورة
      const dx = (x - W / 2) / W, dy = (y - H * 0.35) / H;
      const glow = 1.06 - (dx * dx + dy * dy) * 0.5;
      out[o] = clamp(col[0] * glow);
      out[o + 1] = clamp(col[1] * glow);
      out[o + 2] = clamp(col[2] * glow);
    }
  }
  const svg = fixturesSvg(W, H, bx0, bx1, by0, by1, S, opts.style);
  return sharp(out, { raw: { width: W, height: H, channels: 3 } })
    .composite([{ input: Buffer.from(svg) }])
    .jpeg({ quality: 90 })
    .toBuffer();
}

function sampleTile(t: Tex, pu: number, pv: number, grout: number[]) {
  const g = 0.003;
  const cw = t.tileW + g, ch = t.tileH + g;
  const row = Math.floor(pv / ch);
  if (t.pattern === "brick") pu += (row % 2) * cw * 0.5;
  const iu = pu / cw - Math.floor(pu / cw), iv = pv / ch - Math.floor(pv / ch);
  const lu = iu * cw, lv = iv * ch;
  if (lu > t.tileW || lv > t.tileH) return grout;
  const tx = Math.min(t.w - 1, Math.floor((lu / t.tileW) * t.w));
  const ty = Math.min(t.h - 1, Math.floor((1 - lv / t.tileH) * t.h));
  const i = (ty * t.w + tx) * 3;
  return [t.data[i], t.data[i + 1], t.data[i + 2]];
}

const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

function fixturesSvg(W: number, H: number, bx0: number, bx1: number, by0: number, by1: number, S: (typeof STYLE_LIGHT)[string], style: string) {
  const bw = bx1 - bx0, bh = by1 - by0;
  const vx = bx0 + bw * 0.12, vw = bw * 0.48, vy = by0 + bh * 0.62, vh = bh * 0.2;
  const mx = vx + vw * 0.1, mw = vw * 0.8, my = by0 + bh * 0.14, mh = bh * 0.38;
  const round = style === "classic" || style === "warm" ? mh / 2 : style === "minimal" ? 8 : 4;
  const gx = bx0 + bw * 0.7;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs>
    <linearGradient id="mir" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c9d3d9"/><stop offset=".5" stop-color="#eef3f5"/><stop offset="1" stop-color="#b9c5cc"/></linearGradient>
    <linearGradient id="glass" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#dfeef4" stop-opacity=".18"/><stop offset=".5" stop-color="#ffffff" stop-opacity=".32"/><stop offset="1" stop-color="#dfeef4" stop-opacity=".14"/></linearGradient>
    <filter id="sh" x="-20%" y="-20%" width="140%" height="160%"><feGaussianBlur stdDeviation="10"/></filter>
  </defs>
  <!-- ظل المغسلة -->
  <rect x="${vx + 10}" y="${vy + vh + 6}" width="${vw - 20}" height="${bh * 0.08}" fill="#000" opacity=".22" filter="url(#sh)"/>
  <!-- المرآة -->
  <rect x="${mx}" y="${my}" width="${mw}" height="${mh}" rx="${round}" fill="url(#mir)" stroke="${S.metal}" stroke-width="5"/>
  <rect x="${mx + mw * 0.15}" y="${my - 14}" width="${mw * 0.7}" height="6" rx="3" fill="${S.metal}" opacity=".9"/>
  <!-- المغسلة المعلّقة -->
  <rect x="${vx}" y="${vy}" width="${vw}" height="${vh * 0.18}" rx="4" fill="${S.top}"/>
  <rect x="${vx + 6}" y="${vy + vh * 0.18}" width="${vw - 12}" height="${vh * 0.82}" rx="3" fill="${S.vanity}"/>
  <line x1="${vx + vw / 2}" y1="${vy + vh * 0.25}" x2="${vx + vw / 2}" y2="${vy + vh * 0.95}" stroke="#000" stroke-opacity=".15" stroke-width="2"/>
  <rect x="${vx + vw * 0.47}" y="${vy - 22}" width="${vw * 0.06}" height="22" rx="3" fill="${S.metal}"/>
  <!-- زجاج الدش -->
  <polygon points="${gx},${by0 + bh * 0.02} ${gx},${by1} ${W * 0.97},${H * 0.97} ${W * 0.97},${-H * 0.02}" fill="url(#glass)" stroke="${S.metal}" stroke-opacity=".7" stroke-width="3"/>
  <circle cx="${bx1 - bw * 0.1}" cy="${by0 + bh * 0.1}" r="${bw * 0.035}" fill="${S.metal}"/>
  <rect x="${bx1 - bw * 0.105}" y="${by0 + bh * 0.13}" width="4" height="${bh * 0.25}" fill="${S.metal}"/>
  <!-- المرحاض المعلّق -->
  <ellipse cx="${bx0 - W * 0.06}" cy="${by1 + H * 0.16}" rx="${W * 0.05}" ry="${H * 0.035}" fill="#000" opacity=".18" filter="url(#sh)"/>
  <path d="M ${bx0 - W * 0.115} ${by1 - H * 0.02} h ${W * 0.1} v ${H * 0.07} q 0 ${H * 0.07} ${-W * 0.05} ${H * 0.075} q ${-W * 0.05} 0 ${-W * 0.05} ${-H * 0.075} z" fill="#f7f7f5" stroke="#d8d8d4" stroke-width="2"/>
</svg>`;
}
