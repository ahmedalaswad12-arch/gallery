// منطق حساب الكميات — مشترك بين الواجهة والخادم
export type AreaInput =
  | { kind: "floor"; mode: "dims"; length: number; width: number; label?: string }
  | { kind: "floor"; mode: "area"; area: number; label?: string }
  | {
      kind: "wall";
      height: number;
      width: number;
      openings?: { width: number; height: number; count?: number }[];
      label?: string;
    };

export function areaOf(a: AreaInput): number {
  if (a.kind === "floor") {
    return a.mode === "dims" ? pos(a.length) * pos(a.width) : pos(a.area);
  }
  const gross = pos(a.height) * pos(a.width);
  const openings = (a.openings ?? []).reduce(
    (s, o) => s + pos(o.width) * pos(o.height) * Math.max(1, Math.floor(o.count ?? 1)),
    0,
  );
  return Math.max(0, gross - openings);
}

function pos(n: number) {
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export type QuantityResult = {
  baseSqm: number;
  wastePercent: number;
  wasteSqm: number;
  totalSqm: number;
  tileSqm: number;
  tiles: number;
  boxes: number | null;
  boxSqm: number | null; // المساحة الفعلية المشتراة بالكراتين
};

/**
 * الكمية مع الهدر = المساحة × (1 + الهدر)
 * عدد البلاطات = سقف(الكمية مع الهدر ÷ مساحة البلاطة)
 * عدد الكراتين = سقف(عدد البلاطات ÷ بلاطات الكرتون)
 */
export function computeQuantity(opts: {
  baseSqm: number;
  tileWidthCm: number;
  tileLengthCm: number;
  wastePercent: number;
  tilesPerBox?: number | null;
  sqmPerBox?: number | null;
}): QuantityResult {
  const base = round2(Math.max(0, opts.baseSqm));
  const wastePercent = Math.max(0, opts.wastePercent);
  // نستخدم round2 لتفادي أخطاء الفاصلة العائمة (20×1.1 = 22.000000000000004)
  const total = round2(base * (1 + wastePercent / 100));
  const tileSqm = (opts.tileWidthCm / 100) * (opts.tileLengthCm / 100);
  const tiles = tileSqm > 0 ? Math.ceil(round4(total / tileSqm)) : 0;
  let boxes: number | null = null;
  let boxSqm: number | null = null;
  if (opts.tilesPerBox && opts.tilesPerBox > 0) {
    boxes = Math.ceil(tiles / opts.tilesPerBox);
    boxSqm = round2(boxes * opts.tilesPerBox * tileSqm);
  } else if (opts.sqmPerBox && opts.sqmPerBox > 0) {
    boxes = Math.ceil(round4(total / opts.sqmPerBox));
    boxSqm = round2(boxes * opts.sqmPerBox);
  }
  return {
    baseSqm: base,
    wastePercent,
    wasteSqm: round2(total - base),
    totalSqm: total,
    tileSqm: round4(tileSqm),
    tiles,
    boxes,
    boxSqm,
  };
}

function round4(n: number) {
  return Math.round(n * 10000) / 10000;
}
