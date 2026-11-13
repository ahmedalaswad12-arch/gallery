import type { Pt, Quad } from "./geometry";

const mk = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
};

/**
 * قناع سطح = (الأساس ∪ الإضافات) − المحذوف − المناطق المحمية
 * الأساس: قناع الذكاء الاصطناعي (للأرضية) أو مضلع الرباعي (للجدران)
 * يعمل بنصف الدقة لتوفير الذاكرة على الجوال.
 */
export class SurfaceMask {
  base: HTMLCanvasElement;
  adds: HTMLCanvasElement;
  erases: HTMLCanvasElement;
  final: HTMLCanvasElement;
  version = 0;
  undo: { adds: ImageData; erases: ImageData }[] = [];
  constructor(public w: number, public h: number, public scale: number) {
    const W = Math.round(w * scale), H = Math.round(h * scale);
    this.base = mk(W, H);
    this.adds = mk(W, H);
    this.erases = mk(W, H);
    this.final = mk(W, H);
  }
  setBaseImage(img: CanvasImageSource) {
    const c = this.base.getContext("2d")!;
    c.clearRect(0, 0, this.base.width, this.base.height);
    // القناع الرمادي (أبيض = أرضية) ← قناة ألفا
    c.drawImage(img, 0, 0, this.base.width, this.base.height);
    const d = c.getImageData(0, 0, this.base.width, this.base.height);
    for (let i = 0; i < d.data.length; i += 4) {
      d.data[i + 3] = d.data[i];
      d.data[i] = d.data[i + 1] = d.data[i + 2] = 255;
    }
    c.putImageData(d, 0, 0);
  }
  setBasePolygon(pts: Pt[]) {
    const c = this.base.getContext("2d")!;
    c.clearRect(0, 0, this.base.width, this.base.height);
    fillPoly(c, pts, this.scale, "#fff");
  }
  snapshot() {
    const g = (c: HTMLCanvasElement) => c.getContext("2d")!.getImageData(0, 0, c.width, c.height);
    this.undo.push({ adds: g(this.adds), erases: g(this.erases) });
    if (this.undo.length > 8) this.undo.shift();
  }
  popUndo() {
    const s = this.undo.pop();
    if (!s) return false;
    this.adds.getContext("2d")!.putImageData(s.adds, 0, 0);
    this.erases.getContext("2d")!.putImageData(s.erases, 0, 0);
    return true;
  }
  resetEdits() {
    this.snapshot();
    this.adds.getContext("2d")!.clearRect(0, 0, this.adds.width, this.adds.height);
    this.erases.getContext("2d")!.clearRect(0, 0, this.erases.width, this.erases.height);
  }
  /** يرسم ضربة فرشاة أو مضلعًا في طبقة الإضافة أو الحذف */
  paint(layer: "adds" | "erases", draw: (ctx: CanvasRenderingContext2D, s: number) => void) {
    const target = this[layer], other = layer === "adds" ? this.erases : this.adds;
    const t = target.getContext("2d")!;
    draw(t, this.scale);
    // الرسم بالإضافة يلغي الحذف في نفس المكان والعكس
    const o = other.getContext("2d")!;
    o.save();
    o.globalCompositeOperation = "destination-out";
    draw(o, this.scale);
    o.restore();
  }
  compose(protect?: HTMLCanvasElement) {
    const c = this.final.getContext("2d")!;
    c.globalCompositeOperation = "source-over";
    c.clearRect(0, 0, this.final.width, this.final.height);
    c.drawImage(this.base, 0, 0);
    c.drawImage(this.adds, 0, 0);
    c.globalCompositeOperation = "destination-out";
    c.drawImage(this.erases, 0, 0);
    if (protect) c.drawImage(protect, 0, 0, this.final.width, this.final.height);
    c.globalCompositeOperation = "source-over";
    this.version++;
  }
}

export function fillPoly(c: CanvasRenderingContext2D, pts: Pt[], s: number, color = "#fff") {
  if (pts.length < 3) return;
  c.fillStyle = color;
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x * s, y * s) : c.moveTo(x * s, y * s)));
  c.closePath();
  c.fill();
}

export function strokeLine(c: CanvasRenderingContext2D, a: Pt, b: Pt, size: number, s: number) {
  c.strokeStyle = "#fff";
  c.fillStyle = "#fff";
  c.lineCap = "round";
  c.lineJoin = "round";
  c.lineWidth = size * s;
  c.beginPath();
  c.moveTo(a[0] * s, a[1] * s);
  c.lineTo(b[0] * s, b[1] * s);
  c.stroke();
}

/** مساحة المنطقة المقنّعة على المستوى الحقيقي (م²) مقسّمة عند ارتفاع split */
export function maskedPlaneArea(mask: HTMLCanvasElement, Hinv: number[], imgW: number, planeW: number, planeH: number, split: number | null) {
  const step = Math.max(2, Math.round(mask.width / 160));
  const d = mask.getContext("2d")!.getImageData(0, 0, mask.width, mask.height).data;
  const s = imgW / mask.width;
  const toPlane = (x: number, y: number): [number, number, number] => {
    const X = Hinv[0] * x + Hinv[1] * y + Hinv[2], Y = Hinv[3] * x + Hinv[4] * y + Hinv[5], W = Hinv[6] * x + Hinv[7] * y + Hinv[8];
    return [(X / W) * planeW, (Y / W) * planeH, W];
  };
  let lower = 0, upper = 0;
  for (let y = 0; y + step < mask.height; y += step)
    for (let x = 0; x + step < mask.width; x += step) {
      const a = d[((y + (step >> 1)) * mask.width + x + (step >> 1)) * 4 + 3] / 255;
      if (a < 0.5) continue;
      const p0 = toPlane(x * s, y * s), p1 = toPlane((x + step) * s, y * s), p2 = toPlane(x * s, (y + step) * s);
      if (p0[2] * p1[2] <= 0 || p0[2] * p2[2] <= 0) continue;
      const area = Math.abs((p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0]));
      if (!Number.isFinite(area) || area > 2) continue; // تجاهل البكسلات القريبة من خط الأفق
      if (split != null && p0[1] >= split) upper += area;
      else lower += area;
    }
  return { lower, upper };
}

export function quadPoints(q: Quad): Pt[] {
  return [q[0], q[1], q[2], q[3]];
}
