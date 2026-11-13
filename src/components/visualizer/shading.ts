/**
 * خريطة الإضاءة: تستخلص الظلال وتدرّج الإضاءة من الصورة الأصلية داخل منطقة التطبيق
 * (تمويه مقنّع يزيل تفاصيل البلاط القديم وفواصله ويُبقي الظلال الناعمة تحت الأثاث وانعكاس الضوء).
 * الناتج: نسبة الإضاءة مقسومة على 2 لتتسع لقيم أكبر من 1.
 */
export function computeShading(photo: ImageData, mask: ImageData, radius = 5) {
  const { width: w, height: h } = photo;
  const lum = new Float32Array(w * h), m = new Float32Array(w * h);
  const lit: number[] = [];
  for (let i = 0; i < w * h; i++) {
    const r = photo.data[i * 4], g = photo.data[i * 4 + 1], b = photo.data[i * 4 + 2];
    const L = Math.pow((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255, 2.2);
    const a = mask.data[i * 4 + 3] / 255;
    lum[i] = L * a;
    m[i] = a;
    if (a > 0.5) lit.push(L);
  }
  // مرجع الإضاءة = المئين 65 (وليس المتوسط) حتى لا ترفع الظلال المرجع فتُحرق المناطق المضيئة
  lit.sort((x, y) => x - y);
  const mean = lit.length ? lit[Math.floor(lit.length * 0.65)] : 0.5;
  const bl = boxBlur3(lum, w, h, radius), bm = boxBlur3(m, w, h, radius);
  const out = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const v = bm[i] > 0.02 ? bl[i] / bm[i] : mean;
    let ratio = mean > 1e-4 ? v / mean : 1;
    ratio = Math.min(1.6, Math.max(0.1, ratio));
    const enc = Math.round((ratio / 2) * 255);
    out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = enc;
    out[i * 4 + 3] = 255;
  }
  return new ImageData(out, w, h);
}

function boxBlur3(src: Float32Array, w: number, h: number, r: number) {
  let a = src, b = new Float32Array(src.length);
  for (let pass = 0; pass < 3; pass++) {
    blurH(a, b, w, h, r);
    const c = new Float32Array(src.length);
    blurV(b, c, w, h, r);
    a = c;
  }
  return a;
}
function blurH(s: Float32Array, d: Float32Array, w: number, h: number, r: number) {
  for (let y = 0; y < h; y++) {
    let acc = 0;
    const o = y * w;
    for (let x = -r; x <= r; x++) acc += s[o + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      d[o + x] = acc / (2 * r + 1);
      acc += s[o + Math.min(w - 1, x + r + 1)] - s[o + Math.max(0, x - r)];
    }
  }
}
function blurV(s: Float32Array, d: Float32Array, w: number, h: number, r: number) {
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += s[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      d[y * w + x] = acc / (2 * r + 1);
      acc += s[Math.min(h - 1, y + r + 1) * w + x] - s[Math.max(0, y - r) * w + x];
    }
  }
}

/** متوسط لون الإضاءة في الصورة كاملة (لإعطاء البلاط نفس دفء/برودة إضاءة الغرفة) */
export function lightTint(photo: ImageData): [number, number, number] {
  let r = 0, g = 0, b = 0;
  const n = photo.width * photo.height;
  for (let i = 0; i < n; i++) { r += photo.data[i * 4]; g += photo.data[i * 4 + 1]; b += photo.data[i * 4 + 2]; }
  r /= n; g /= n; b /= n;
  const l = (r + g + b) / 3 || 1;
  return [r / l, g / l, b / l];
}
