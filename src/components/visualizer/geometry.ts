export type Pt = [number, number];
export type Quad = [Pt, Pt, Pt, Pt]; // p0 أسفل-يسار، p1 أسفل-يمين، p2 أعلى-يمين، p3 أعلى-يسار
export type Mat3 = number[]; // صف بصف (row-major) 9 عناصر

/** مصفوفة إسقاط (homography) تحوّل المربع الوحدوي إلى الرباعي */
export function squareToQuad(q: Quad): Mat3 {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  let g = 0, h = 0;
  if (Math.abs(dx3) > 1e-9 || Math.abs(dy3) > 1e-9) {
    const den = dx1 * dy2 - dx2 * dy1;
    g = (dx3 * dy2 - dx2 * dy3) / den;
    h = (dx1 * dy3 - dx3 * dy1) / den;
  }
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
}

export function invert3(m: Mat3): Mat3 {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C;
  const k = 1 / det;
  return [A * k, -(b * i - c * h) * k, (b * f - c * e) * k, B * k, (a * i - c * g) * k, -(a * f - c * d) * k, C * k, -(a * h - b * g) * k, (a * e - b * d) * k];
}

export function apply(m: Mat3, x: number, y: number): [number, number, number] {
  const X = m[0] * x + m[1] * y + m[2], Y = m[3] * x + m[4] * y + m[5], W = m[6] * x + m[7] * y + m[8];
  return [X / W, Y / W, W];
}

/** تقدير أولي لرباعي الأرضية بمنظور نقطة تلاشي واحدة انطلاقًا من أعلى حد للأرضية */
export function floorQuadFromTop(W: number, H: number, topY: number, vpX = W / 2): Quad {
  const top = Math.min(Math.max(topY, H * 0.2), H * 0.85);
  const horizon = top - (H - top) * 0.45;
  const bottomY = H;
  const xl = -W * 0.12, xr = W * 1.12;
  const k = (top - horizon) / (bottomY - horizon);
  return [
    [xl, bottomY],
    [xr, bottomY],
    [vpX + (xr - vpX) * k, top],
    [vpX + (xl - vpX) * k, top],
  ];
}

/** تخطيط افتراضي لحمّام بمنظور نقطة واحدة: جدار خلفي وجداران جانبيان وأرضية */
export function defaultBathroomQuads(W: number, H: number) {
  const bx0 = W * 0.24, bx1 = W * 0.76, by0 = H * 0.1, by1 = H * 0.66;
  const back: Quad = [[bx0, by1], [bx1, by1], [bx1, by0], [bx0, by0]];
  const left: Quad = [[-W * 0.02, H * 1.0], [bx0, by1], [bx0, by0], [-W * 0.02, -H * 0.12]];
  const right: Quad = [[bx1, by1], [W * 1.02, H * 1.0], [W * 1.02, -H * 0.12], [bx1, by0]];
  const floor: Quad = [[-W * 0.02, H * 1.0], [W * 1.02, H * 1.0], [bx1, by1], [bx0, by1]];
  const shower: Quad = [[bx0 + (bx1 - bx0) * 0.55, by1], [bx1, by1], [bx1, by0], [bx0 + (bx1 - bx0) * 0.55, by0]];
  return { back, left, right, floor, shower };
}
