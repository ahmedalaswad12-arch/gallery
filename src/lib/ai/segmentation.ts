import sharp from "sharp";

/**
 * واجهة موحّدة لمزودي التعرف على الأرضية — يمكن إضافة مزود جديد دون تغيير الواجهة الأمامية.
 * كل المزودين يعيدون قناعًا رماديًا (أبيض = أرضية) بنفس أبعاد الصورة.
 */
export type SegmentResult = { mask: Buffer; provider: string; topY: number; vpX: number; confidence: number };
export interface SegmentationProvider {
  name: string;
  segmentFloor(image: Buffer, w: number, h: number): Promise<SegmentResult>;
}

/* ───────────────────────── المزود المحلي (بدون إنترنت) ─────────────────────────
 * خوارزمية رؤية حاسوبية: نمو منطقة (region growing) من أسفل الصورة في فضاء ألوان Lab
 * مع إيقاف عند الحواف القوية (Sobel)، ثم تنظيف مورفولوجي وتنعيم الحواف.
 * تعمل جيدًا مع الأرضيات المتجانسة نسبيًا، والنتيجة قابلة للتعديل يدويًا بالفرشاة. */
export const localProvider: SegmentationProvider = {
  name: "local-cv",
  async segmentFloor(image, W, H) {
    const SW = 320;
    const SH = Math.max(32, Math.round((H / W) * SW));
    const { data } = await sharp(image).resize(SW, SH, { fit: "fill" }).blur(1.2).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const n = SW * SH;
    const L = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const [l, a, b] = rgb2lab(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]);
      L[i] = l; A[i] = a; B[i] = b;
    }
    // حواف «درجية» فقط: فرق متوسط الإضاءة على جانبي البكسل (يتجاهل فواصل البلاط الرفيعة لأنها خطوط وليست حدودًا بين سطحين)
    // الوسيط (median) لخمس عينات على كل جانب يتجاهل الخطوط الرفيعة كليًا
    const med5 = (v: number[]) => v.sort((p, q) => p - q)[2];
    const stepV = (x: number, y: number) => {
      const u: number[] = [], d: number[] = [];
      for (let k = 2; k <= 6; k++) { u.push(L[Math.max(0, y - k) * SW + x]); d.push(L[Math.min(SH - 1, y + k) * SW + x]); }
      return Math.abs(med5(u) - med5(d));
    };
    const stepH = (x: number, y: number) => {
      const l: number[] = [], r: number[] = [];
      for (let k = 2; k <= 6; k++) { l.push(L[y * SW + Math.max(0, x - k)]); r.push(L[y * SW + Math.min(SW - 1, x + k)]); }
      return Math.abs(med5(l) - med5(r));
    };
    const grad = new Float32Array(n);
    for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) grad[y * SW + x] = Math.max(stepV(x, y), stepH(x, y));
    // نموذج لون البذور: الشريط السفلي الأوسط
    const seeds: number[] = [];
    for (let y = Math.floor(SH * 0.86); y < SH - 1; y++) for (let x = Math.floor(SW * 0.25); x < SW * 0.75; x++) seeds.push(y * SW + x);
    const med = (arr: Float32Array) => { const v = seeds.map((i) => arr[i]).sort((a, b) => a - b); return v[Math.floor(v.length / 2)]; };
    const mL = med(L), mA = med(A), mB = med(B);
    const dists = seeds.map((i) => deltaE(L[i], A[i], B[i], mL, mA, mB)).sort((a, b) => a - b);
    const spread = dists[Math.floor(dists.length * 0.8)];
    const globalTol = Math.min(38, Math.max(14, spread * 2.6));
    const localTol = 7.5;
    const gradTol = 5;

    const mask = new Uint8Array(n);
    const queue = new Int32Array(n);
    let qh = 0, qt = 0;
    for (const i of seeds) if (deltaE(L[i], A[i], B[i], mL, mA, mB) < globalTol) { mask[i] = 1; queue[qt++] = i; }
    const minY = Math.floor(SH * 0.18);
    while (qh < qt) {
      const i = queue[qh++];
      const x = i % SW, y = (i / SW) | 0;
      const nb = [x > 0 ? i - 1 : -1, x < SW - 1 ? i + 1 : -1, y > minY ? i - SW : -1, y < SH - 1 ? i + SW : -1];
      for (const j of nb) {
        if (j < 0 || mask[j]) continue;
        if (grad[j] > gradTol) continue;
        if (Math.hypot((L[j] - L[i]) * (L[j] < L[i] ? 0.6 : 1), A[j] - A[i], B[j] - B[i]) > localTol) continue;
        // سماح أعلى بتغير الإضاءة (L) مقارنة باللون
        // الظلال على الأرضية أغمق من الأرضية، بينما الجدران عادة أفتح منها — لذلك نتسامح مع الأغمق أكثر
        const dl = L[j] < mL ? (mL - L[j]) * 0.25 : (L[j] - mL) * 0.9, dc = Math.hypot(A[j] - mA, B[j] - mB);
        if (Math.hypot(dl, dc) > globalTol) continue;
        mask[j] = 1;
        queue[qt++] = j;
      }
    }
    // قصّ التسرّب: إذا امتد القناع عبر حافة أفقية قوية (خط التقاء الأرضية بالجدار) فكل ما فوقها جدار
    let maskTop = SH;
    for (let y = 0; y < SH && maskTop === SH; y++) { let c = 0; for (let x = 0; x < SW; x++) c += mask[y * SW + x]; if (c > SW * 0.06) maskTop = y; }
    const searchBottom = Math.floor(maskTop + (SH - maskTop) * 0.5);
    let cutY = -1;
    for (let y = searchBottom; y > Math.max(minY, maskTop) + 4; y--) {
      let through = 0, strong = 0;
      for (let x = 0; x < SW; x++) {
        const i = y * SW + x;
        if (!mask[i] || !mask[i - 4 * SW]) continue;
        through++;
        if (stepV(x, y) > gradTol * 0.8) strong++;
      }
      if (through > SW * 0.08 && strong > through * 0.5) cutY = y; // نحتفظ بأعلى صف (الأبعد) يحقق الشرط
    }
    if (cutY > 0) {
      if (process.env.SEG_DEBUG) console.log("leak cut at", cutY, "of", SH);
      for (let i = 0; i < (cutY - 1) * SW; i++) mask[i] = 0;
    }
    // تمرير ثانٍ: ضم الظلال الملاصقة (نفس لون الأرضية تقريبًا لكن أغمق)
    const rows = mask.reduce((acc, v, i) => (v ? Math.min(acc, (i / SW) | 0) : acc), SH);
    qh = 0; qt = 0;
    for (let i = 0; i < n; i++) if (mask[i]) queue[qt++] = i;
    while (qh < qt) {
      const i = queue[qh++];
      const x = i % SW, y = (i / SW) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < SW - 1 ? i + 1 : -1, y > rows ? i - SW : -1, y < SH - 1 ? i + SW : -1]) {
        if (j < 0 || mask[j]) continue;
        if (L[j] > mL + 2 || L[j] < mL * 0.55) continue;
        const sat = Math.hypot(mA, mB), satJ = Math.hypot(A[j], B[j]);
        // الظل يحافظ تقريبًا على درجة اللون (hue) ويقل تشبعه مع الإضاءة
        const hueOk = sat < 4 || Math.abs(Math.atan2(B[j], A[j]) - Math.atan2(mB, mA)) < 0.5;
        if (!hueOk || satJ > sat * 1.1 + 2 || Math.hypot(A[j] - A[i], B[j] - B[i]) > 3.5) continue;
        mask[j] = 1;
        queue[qt++] = j;
      }
    }
    // تمدد مقيّد باللون لإغلاق الهالة حول الأثاث (نافذة كاشف الحواف تترك هامشًا ~6 بكسل)
    for (let it = 0; it < 5; it++) {
      const add: number[] = [];
      for (let i = 0; i < n; i++) {
        if (mask[i]) continue;
        const x = i % SW, y = (i / SW) | 0;
        if (y < minY) continue;
        for (const j of [x > 0 ? i - 1 : -1, x < SW - 1 ? i + 1 : -1, y > 0 ? i - SW : -1, y < SH - 1 ? i + SW : -1]) {
          if (j < 0 || !mask[j]) continue;
          const d = Math.hypot((L[i] - L[j]) * (L[i] < L[j] ? 0.5 : 1), A[i] - A[j], B[i] - B[j]);
          const dm = Math.hypot(L[i] < mL ? (mL - L[i]) * 0.3 : (L[i] - mL) * 0.9, A[i] - mA, B[i] - mB);
          if (d < localTol * 0.8 && dm < globalTol && L[i] > mL * 0.6) { add.push(i); break; }
        }
      }
      for (const i of add) mask[i] = 1;
    }
    // فتح فقط (إزالة النقاط المعزولة) — بدون إغلاق حتى لا تُغطّى أرجل الطاولات والكراسي الرفيعة
    let m = morph(mask, SW, SH, "open", 1);
    m = fillSmallHoles(m, SW, SH, Math.floor(n * 0.004), (comp) => {
      // فجوة كبيرة لكن لونها مطابق للأرضية (أرضية محصورة بين الأثاث والظلال) ← تُضم
      if (comp.length > n * 0.15) return false;
      let ok = 0;
      for (const i of comp) if (Math.hypot(L[i] < mL ? (mL - L[i]) * 0.25 : (L[i] - mL) * 0.9, A[i] - mA, B[i] - mB) < globalTol * 0.6) ok++;
      return ok > comp.length * 0.85;
    });
    // أعلى صف بتغطية معتبرة + مركز الأرضية الأفقي (لتقدير المنظور)
    let topY = SH, sx = 0, sc = 0;
    for (let y = 0; y < SH; y++) {
      let c = 0;
      for (let x = 0; x < SW; x++) if (m[y * SW + x]) { c++; sx += x; sc++; }
      if (c > SW * 0.06 && topY === SH) topY = y;
    }
    const coverage = sc / n;
    const grey = Buffer.alloc(n);
    for (let i = 0; i < n; i++) grey[i] = m[i] ? 255 : 0;
    const out = await sharp(grey, { raw: { width: SW, height: SH, channels: 1 } }).resize(W, H, { kernel: "cubic" }).blur(1).png().toBuffer();
    return {
      mask: out,
      provider: "local-cv",
      topY: (topY / SH) * H,
      vpX: sc ? ((sx / sc) / SW) * W : W / 2,
      confidence: coverage > 0.05 && coverage < 0.8 ? 0.6 : 0.3,
    };
  },
};

/* ───────────────────────── Replicate (اختياري) ─────────────────────────
 * أي نموذج تجزئة نصية (مثل Grounded-SAM) يقبل صورة ووصفًا نصيًا ويعيد قناعًا.
 * REPLICATE_SEGMENTATION_MODEL = "owner/model:version" */
export const replicateProvider: SegmentationProvider = {
  name: "replicate",
  async segmentFloor(image, W, H) {
    const token = process.env.REPLICATE_API_TOKEN;
    const model = process.env.REPLICATE_SEGMENTATION_MODEL;
    if (!token || !model) throw new Error("Replicate غير مهيأ");
    const version = model.split(":")[1];
    const dataUrl = `data:image/jpeg;base64,${(await sharp(image).resize(1024, 1024, { fit: "inside" }).jpeg({ quality: 88 }).toBuffer()).toString("base64")}`;
    const res = await fetch("https://api.replicate.com/v1/predictions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Prefer: "wait=60" },
      body: JSON.stringify({ version, input: { image: dataUrl, mask_prompt: "floor", negative_mask_prompt: "rug, carpet, furniture, sofa, table, chair, person, wall", adjustment_factor: -5 } }),
    });
    let pred = await res.json();
    for (let i = 0; i < 30 && pred.status !== "succeeded" && pred.status !== "failed"; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      pred = await (await fetch(pred.urls.get, { headers: { Authorization: `Bearer ${token}` } })).json();
    }
    if (pred.status !== "succeeded") throw new Error(`Replicate: ${pred.error ?? pred.status}`);
    const outputs: string[] = Array.isArray(pred.output) ? pred.output : [pred.output];
    const url = outputs.find((u) => /mask/i.test(u) && !/inverted/i.test(u)) ?? outputs[outputs.length - 1];
    const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
    const mask = await sharp(buf).resize(W, H, { fit: "fill" }).greyscale().png().toBuffer();
    const { data, info } = await sharp(mask).resize(200, Math.round((200 * H) / W), { fit: "fill" }).raw().toBuffer({ resolveWithObject: true });
    let topY = info.height, sx = 0, sc = 0;
    for (let y = 0; y < info.height; y++) {
      let c = 0;
      for (let x = 0; x < info.width; x++) if (data[y * info.width + x] > 127) { c++; sx += x; sc++; }
      if (c > info.width * 0.06 && topY === info.height) topY = y;
    }
    // لا نرسل الصور لأي طرف لغرض التدريب — Replicate لا يستخدم مدخلات API للتدريب ويحذفها بعد ساعة (راجع شروطهم)
    return { mask, provider: "replicate", topY: (topY / info.height) * H, vpX: sc ? (sx / sc / info.width) * W : W / 2, confidence: 0.85 };
  },
};

/**
 * تجزئة سطح داخل مضلع (جدار/أرضية حمام): يستبعد الأدوات الصحية والمرايا والأثاث.
 * البذور = أكبر مكوّن متصل من البكسلات القريبة من اللون السائد للسطح، ثم نمو مقيّد بالحواف داخل المضلع.
 */
export async function segmentRegion(image: Buffer, W: number, H: number, polygon: [number, number][]): Promise<Buffer> {
  const SW = 360;
  const SH = Math.max(32, Math.round((H / W) * SW));
  const sx = SW / W, sy = SH / H;
  const { data } = await sharp(image).resize(SW, SH, { fit: "fill" }).blur(1).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const n = SW * SH;
  const L = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n), inside = new Uint8Array(n);
  const poly = polygon.map(([x, y]) => [x * sx, y * sy]);
  for (let y = 0; y < SH; y++)
    for (let x = 0; x < SW; x++) {
      const i = y * SW + x;
      const [l, a, b] = rgb2lab(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]);
      L[i] = l; A[i] = a; B[i] = b;
      inside[i] = pointInPoly(x + 0.5, y + 0.5, poly) ? 1 : 0;
    }
  const ids: number[] = [];
  for (let i = 0; i < n; i++) if (inside[i]) ids.push(i);
  if (ids.length < 20) return emptyMask(W, H);
  const med = (arr: Float32Array) => { const v = ids.map((i) => arr[i]).sort((p, q) => p - q); return v[v.length >> 1]; };
  const mL = med(L), mA = med(A), mB = med(B);
  const dist = (i: number) => Math.hypot(L[i] < mL ? (mL - L[i]) * 0.35 : (L[i] - mL) * 0.8, (A[i] - mA) * 1.6, (B[i] - mB) * 1.6);
  // حواف درجية (وسيط 5 عينات) — حدود المرايا والمغاسل والمراحيض
  const med5 = (v: number[]) => v.sort((p, q) => p - q)[2];
  const grad = new Float32Array(n);
  for (const i of ids) {
    const x = i % SW, y = (i / SW) | 0;
    const u: number[] = [], d: number[] = [], l: number[] = [], r: number[] = [];
    for (let k = 2; k <= 6; k++) {
      u.push(L[Math.max(0, y - k) * SW + x]); d.push(L[Math.min(SH - 1, y + k) * SW + x]);
      l.push(L[y * SW + Math.max(0, x - k)]); r.push(L[y * SW + Math.min(SW - 1, x + k)]);
    }
    grad[i] = Math.max(Math.abs(med5(u) - med5(d)), Math.abs(med5(l) - med5(r)));
  }
  const near = new Uint8Array(n);
  for (const i of ids) if (dist(i) < 6 && grad[i] < 3.5) near[i] = 1;
  // أكبر مكون متصل = السطح نفسه
  const comp = new Int32Array(n).fill(-1);
  let best = -1, bestSize = 0, cid = 0;
  const stack: number[] = [];
  for (const s0 of ids) {
    if (!near[s0] || comp[s0] >= 0) continue;
    let size = 0;
    stack.push(s0); comp[s0] = cid;
    while (stack.length) {
      const i = stack.pop()!; size++;
      const x = i % SW, y = (i / SW) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < SW - 1 ? i + 1 : -1, y > 0 ? i - SW : -1, y < SH - 1 ? i + SW : -1])
        if (j >= 0 && near[j] && comp[j] < 0) { comp[j] = cid; stack.push(j); }
    }
    if (size > bestSize) { bestSize = size; best = cid; }
    cid++;
  }
  const mask = new Uint8Array(n);
  const queue: number[] = [];
  for (const i of ids) if (comp[i] === best) { mask[i] = 1; queue.push(i); }
  // نمو بسيط لضم التدرجات والظلال الناعمة
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q];
    const x = i % SW, y = (i / SW) | 0;
    for (const j of [x > 0 ? i - 1 : -1, x < SW - 1 ? i + 1 : -1, y > 0 ? i - SW : -1, y < SH - 1 ? i + SW : -1]) {
      if (j < 0 || mask[j] || !inside[j]) continue;
      if (grad[j] > 3.5 || Math.hypot((L[j] - L[i]) * (L[j] < L[i] ? 0.5 : 1), A[j] - A[i], B[j] - B[i]) > 2 || dist(j) > 10) continue;
      mask[j] = 1; queue.push(j);
    }
  }
  // إغلاق الهامش الرفيع عند حدود السطح (نافذة كاشف الحواف)
  for (let it = 0; it < 6; it++) {
    const add: number[] = [];
    for (const i of ids) {
      if (mask[i]) continue;
      const x = i % SW, y = (i / SW) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < SW - 1 ? i + 1 : -1, y > 0 ? i - SW : -1, y < SH - 1 ? i + SW : -1])
        if (j >= 0 && mask[j] && dist(i) < 8 && Math.hypot(L[i] - L[j], A[i] - A[j], B[i] - B[j]) < 3) { add.push(i); break; }
    }
    for (const i of add) mask[i] = 1;
  }
  const m = fillSmallHoles(mask, SW, SH, Math.floor(n * 0.0015));
  const grey = Buffer.alloc(n);
  for (let i = 0; i < n; i++) grey[i] = m[i] && inside[i] ? 255 : 0;
  return sharp(grey, { raw: { width: SW, height: SH, channels: 1 } }).resize(W, H, { kernel: "cubic" }).blur(1).png().toBuffer();
}

function pointInPoly(x: number, y: number, p: number[][]) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
  return c;
}
async function emptyMask(W: number, H: number) {
  return sharp(Buffer.alloc(W * H), { raw: { width: W, height: H, channels: 1 } }).png().toBuffer();
}

export function getSegmentationProvider(): SegmentationProvider {
  return process.env.SEGMENTATION_PROVIDER === "replicate" && process.env.REPLICATE_API_TOKEN ? replicateProvider : localProvider;
}

/* ───── أدوات ───── */
function rgb2lab(r: number, g: number, b: number): [number, number, number] {
  const f = (c: number) => { c /= 255; return c > 0.04045 ? Math.pow((c + 0.055) / 1.055, 2.4) : c / 12.92; };
  const R = f(r), G = f(g), B = f(b);
  const X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047, Y = R * 0.2126 + G * 0.7152 + B * 0.0722, Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const h = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * h(Y) - 16, 500 * (h(X) - h(Y)), 200 * (h(Y) - h(Z))];
}
function deltaE(l1: number, a1: number, b1: number, l2: number, a2: number, b2: number) {
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}
function morph(m: Uint8Array, w: number, h: number, op: "open" | "close", r: number) {
  const dil = (s: Uint8Array) => pass(s, (v) => v > 0);
  const ero = (s: Uint8Array) => pass(s, (v) => v === (2 * r + 1) ** 2);
  function pass(s: Uint8Array, keep: (sum: number) => boolean) {
    const o = new Uint8Array(s.length);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let sum = 0;
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          const xx = Math.min(w - 1, Math.max(0, x + dx)), yy = Math.min(h - 1, Math.max(0, y + dy));
          sum += s[yy * w + xx];
        }
        o[y * w + x] = keep(sum) ? 1 : 0;
      }
    return o;
  }
  return op === "close" ? ero(dil(m)) : dil(ero(m));
}
function fillSmallHoles(m: Uint8Array, w: number, h: number, maxArea: number, fillIf?: (comp: number[]) => boolean) {
  const seen = new Uint8Array(m.length);
  const out = m.slice();
  const stack: number[] = [];
  for (let s = 0; s < m.length; s++) {
    if (m[s] || seen[s]) continue;
    const comp: number[] = [];
    let touchesEdge = false;
    stack.push(s); seen[s] = 1;
    while (stack.length) {
      const i = stack.pop()!;
      comp.push(i);
      const x = i % w, y = (i / w) | 0;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) touchesEdge = true;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1])
        if (j >= 0 && !m[j] && !seen[j]) { seen[j] = 1; stack.push(j); }
    }
    // الفجوات الصغيرة المحاطة بالأرضية (بقع/فواصل) تُملأ، أما الأثاث (فجوات كبيرة) فيبقى محميًا
    if (!touchesEdge && (comp.length <= maxArea || fillIf?.(comp))) for (const i of comp) out[i] = 1;
  }
  return out;
}
