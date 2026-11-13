"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Camera, Download, Share2, ShoppingBag, Undo2, Move, Paintbrush, Eraser, Pentagon, Eye, RotateCcw, Shield, Loader2, Check, Wand2, Upload,
} from "lucide-react";
import type { ProductDTO } from "@/lib/products";
import { cart, track } from "@/lib/cart";
import { makeCartItem } from "@/lib/cart-helpers";
import { Renderer, type Pattern, type SurfaceRender } from "./engine";
import { computeShading } from "./shading";
import { SurfaceMask, fillPoly, strokeLine, maskedPlaneArea, quadPoints } from "./masks";
import { defaultBathroomQuads, floorQuadFromTop, invert3, squareToQuad, type Pt, type Quad } from "./geometry";
import { ProductPicker } from "./ProductPicker";

type Mode = "floor" | "bathroom";
type Tool = "view" | "quad" | "brush-add" | "brush-erase" | "poly-add" | "poly-erase" | "protect";

type Surface = {
  id: string;
  name: string;
  kind: "floor" | "wall";
  enabled: boolean;
  quad: Quad;
  planeW: number;
  planeH: number;
  baseFromQuad: boolean;
  lowerId: string | null;
  upperId: string | null;
  splitOn: boolean;
  split: number;
  pattern: Pattern;
  rotation: number;
  scale: number;
  groutMm: number;
  groutColor: string;
  vary: boolean;
  light: number;
};

const PATTERNS: [Pattern, string][] = [
  ["grid", "مستقيم"],
  ["brick", "متداخل ½"],
  ["third", "متداخل ⅓"],
  ["diagonal", "قطري 45°"],
  ["herringbone", "عظم السمكة"],
];

const GROUTS = [["#e8e4dc", "فاتح"], ["#9b958c", "رمادي"], ["#3a3734", "داكن"], ["#f5f3ef", "أبيض"]] as const;

function newSurface(id: string, name: string, kind: "floor" | "wall", quad: Quad, w: number, h: number, extra: Partial<Surface> = {}): Surface {
  return {
    id, name, kind, enabled: true, quad, planeW: w, planeH: h, baseFromQuad: kind === "wall", lowerId: null, upperId: null,
    splitOn: false, split: 1.2, pattern: "grid", rotation: 0, scale: 1, groutMm: kind === "wall" ? 2 : 3, groutColor: "#e8e4dc",
    vary: true, light: 0.85, ...extra,
  };
}

const hexToRgb = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

export function Studio({ mode, products, initialProductId, wastePercent }: { mode: Mode; products: ProductDTO[]; initialProductId?: string; wastePercent: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<Renderer | null>(null);
  const masksRef = useRef(new Map<string, SurfaceMask>());
  const protectRef = useRef<HTMLCanvasElement | null>(null);
  const texRef = useRef(new Map<string, HTMLImageElement>());
  const triedRef = useRef(new Set<string>());

  const [upload, setUpload] = useState<{ id: string; url: string; width: number; height: number } | null>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [surfaces, setSurfaces] = useState<Surface[]>([]);
  const [selected, setSelected] = useState<string>("");
  const [zone, setZone] = useState<"lower" | "upper">("lower");
  const [tool, setTool] = useState<Tool>("view");
  const [brush, setBrush] = useState(40);
  const [poly, setPoly] = useState<Pt[]>([]);
  const [compare, setCompare] = useState(false);
  const [comparePos, setComparePos] = useState(50);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [maskTick, setMaskTick] = useState(0);
  const [texTick, setTexTick] = useState(0);
  const [consent, setConsent] = useState(false);
  const [savedDesign, setSavedDesign] = useState<string | null>(null);
  const [added, setAdded] = useState(false);
  const [glError, setGlError] = useState("");

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const cur = surfaces.find((s) => s.id === selected) ?? surfaces[0];

  const patch = useCallback((id: string, p: Partial<Surface>) => setSurfaces((ss) => ss.map((s) => (s.id === id ? { ...s, ...p } : s))), []);

  // تحميل صورة الخامة لصنف
  const loadTexture = useCallback((pid: string) => {
    if (texRef.current.has(pid)) return;
    const p = productMap.get(pid);
    if (!p) return;
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => setTexTick((t) => t + 1);
    im.src = p.textureUrl;
    texRef.current.set(pid, im);
  }, [productMap]);

  useEffect(() => {
    surfaces.forEach((s) => { if (s.lowerId) loadTexture(s.lowerId); if (s.upperId) loadTexture(s.upperId); });
  }, [surfaces, loadTexture]);

  // ───── رفع الصورة ─────
  async function onFile(f: File) {
    setError("");
    if (!consent) { setError("يرجى الموافقة على معالجة الصورة أولًا"); return; }
    setBusy(true);
    setStatus("جارٍ رفع الصورة ومعالجتها…");
    const fd = new FormData();
    fd.set("file", f);
    fd.set("consent", "true");
    fd.set("purpose", mode === "floor" ? "ROOM" : "BATHROOM");
    const r = await fetch("/api/visualizer/upload", { method: "POST", body: fd });
    const j = await r.json().catch(() => ({ error: "خطأ في الاتصال" }));
    if (!r.ok) { setError(j.error); setBusy(false); setStatus(""); return; }
    setUpload(j);
    const im = new Image();
    im.onload = () => setImg(im);
    im.src = j.url;
  }

  // ───── تهيئة الأسطح بعد تحميل الصورة ─────
  useEffect(() => {
    if (!img || !upload || !canvasRef.current) return;
    try {
      if (!rendererRef.current) rendererRef.current = new Renderer(canvasRef.current);
      rendererRef.current.setPhoto(img);
    } catch (e) {
      setGlError((e as Error).message);
      setBusy(false);
      return;
    }
    const W = img.naturalWidth, H = img.naturalHeight;
    const scale = Math.min(1, 1024 / Math.max(W, H));
    masksRef.current = new Map();
    const pc = document.createElement("canvas");
    pc.width = Math.round(W * scale);
    pc.height = Math.round(H * scale);
    protectRef.current = pc;
    const first = initialProductId && productMap.has(initialProductId) ? initialProductId : null;

    if (mode === "floor") {
      const s = newSurface("floor", "الأرضية", "floor", floorQuadFromTop(W, H, H * 0.45), 4, 5, { lowerId: first ?? products[0]?.id ?? null });
      masksRef.current.set("floor", new SurfaceMask(W, H, scale));
      setSurfaces([s]);
      setSelected("floor");
      setStatus("جارٍ التعرّف على الأرضية…");
      fetch("/api/visualizer/segment", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ uploadId: upload.id }) })
        .then(async (r) => {
          const j = await r.json();
          if (!r.ok) throw new Error(j.error);
          const m = new Image();
          m.onload = () => {
            const sm = masksRef.current.get("floor")!;
            sm.setBaseImage(m);
            sm.compose();
            patch("floor", { quad: floorQuadFromTop(W, H, j.topY, j.vpX) });
            setMaskTick((t) => t + 1);
            setStatus(j.confidence < 0.5 ? "تم التعرف بشكل تقريبي — راجع حدود الأرضية بالفرشاة إن لزم" : "تم التعرّف على الأرضية ✓");
            setBusy(false);
          };
          m.src = j.mask;
        })
        .catch((e) => {
          // بديل: نصف الصورة السفلي
          const sm = masksRef.current.get("floor")!;
          sm.setBasePolygon([[0, H * 0.55], [W, H * 0.55], [W, H], [0, H]]);
          sm.compose();
          setMaskTick((t) => t + 1);
          setError(`${e.message || "تعذّر التعرف الآلي"} — حدّد الأرضية يدويًا بأدوات التحرير`);
          setBusy(false);
          setStatus("");
        });
    } else {
      const q = defaultBathroomQuads(W, H);
      const wallId = first && productMap.get(first)!.usages.some((u) => u !== "floor") ? first : products.find((p) => p.usages.includes("wall"))?.id ?? null;
      const floorId = first && productMap.get(first)!.usages.includes("floor") ? first : products.find((p) => p.usages.includes("floor"))?.id ?? null;
      const list = [
        newSurface("back", "الجدار الخلفي", "wall", q.back, 2.4, 2.7, { lowerId: wallId }),
        newSurface("left", "الجدار الأيسر", "wall", q.left, 2.2, 2.7, { lowerId: wallId }),
        newSurface("right", "الجدار الأيمن", "wall", q.right, 2.2, 2.7, { lowerId: wallId }),
        newSurface("shower", "منطقة الدش", "wall", q.shower, 1.0, 2.7, { lowerId: wallId, enabled: false }),
        newSurface("floor", "الأرضية", "floor", q.floor, 2.4, 2.2, { lowerId: floorId, groutMm: 3 }),
      ];
      for (const s of list) {
        const m = new SurfaceMask(W, H, scale);
        m.setBasePolygon(quadPoints(s.quad));
        m.compose(protectRef.current);
        masksRef.current.set(s.id, m);
      }
      setSurfaces(list);
      setSelected("back");
      setTool("quad");
      setStatus("اسحب النقاط لتطابق زوايا كل جدار والأرضية، ثم اضغط «التعرف الآلي» لاستبعاد الأدوات الصحية");
      setMaskTick((t) => t + 1);
      detectSurfaces(list);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [img, upload]);

  // إعادة بناء أقنعة الجدران عند تحريك الرباعي
  useEffect(() => {
    let changed = false;
    for (const s of surfaces) {
      const m = masksRef.current.get(s.id);
      if (!m || !s.baseFromQuad) continue;
      const key = JSON.stringify(s.quad);
      if ((m as unknown as { _q?: string })._q === key) continue;
      (m as unknown as { _q?: string })._q = key;
      m.setBasePolygon(quadPoints(s.quad));
      m.compose(protectRef.current ?? undefined);
      changed = true;
    }
    if (changed) setMaskTick((t) => t + 1);
  }, [surfaces]);

  // ───── الرسم ─────
  const renderNow = useCallback(() => {
    const r = rendererRef.current;
    if (!r || !img) return;
    const list: SurfaceRender[] = [];
    for (const s of surfaces) {
      const m = masksRef.current.get(s.id);
      if (!m || !s.enabled) continue;
      const lp = s.lowerId ? productMap.get(s.lowerId) : null;
      if (!lp) continue;
      const up = s.splitOn && s.upperId ? productMap.get(s.upperId) : null;
      const zoneOf = (p: ProductDTO) => ({
        texture: texRef.current.get(p.id)?.complete ? texRef.current.get(p.id)! : null,
        tileW: p.size.widthCm / 100,
        tileH: p.size.lengthCm / 100,
        sheen: (p.finish?.sheen ?? "matte") as "matte" | "satin" | "glossy",
      });
      list.push({
        id: s.id, quad: s.quad, planeW: s.planeW, planeH: s.planeH, mask: m.final, maskVersion: m.version,
        lower: zoneOf(lp), upper: up ? zoneOf(up) : null, split: s.split, pattern: s.pattern, rotation: s.rotation, scale: s.scale,
        groutMm: s.groutMm, groutColor: hexToRgb(s.groutColor), offset: [0, 0], vary: s.vary, light: s.light,
      });
    }
    r.render(list, computeShading);
  }, [surfaces, img, productMap]);

  useEffect(() => {
    const id = requestAnimationFrame(renderNow);
    return () => cancelAnimationFrame(id);
  }, [renderNow, maskTick, texTick]);

  // طبقة إظهار القناع أثناء التحرير
  useEffect(() => {
    const o = overlayRef.current;
    if (!o || !img) return;
    const m = cur && masksRef.current.get(cur.id);
    const editing = tool !== "view" && tool !== "quad";
    o.width = m?.final.width ?? 1;
    o.height = m?.final.height ?? 1;
    const c = o.getContext("2d")!;
    c.clearRect(0, 0, o.width, o.height);
    if (!editing || !m) return;
    c.drawImage(m.final, 0, 0);
    c.globalCompositeOperation = "source-in";
    c.fillStyle = "rgba(165,130,79,0.45)";
    c.fillRect(0, 0, o.width, o.height);
    c.globalCompositeOperation = "source-over";
    if (protectRef.current) {
      const t = document.createElement("canvas");
      t.width = o.width; t.height = o.height;
      const tc = t.getContext("2d")!;
      tc.drawImage(protectRef.current, 0, 0);
      tc.globalCompositeOperation = "source-in";
      tc.fillStyle = "rgba(220,38,38,0.4)";
      tc.fillRect(0, 0, t.width, t.height);
      c.drawImage(t, 0, 0);
    }
  }, [maskTick, tool, cur, img]);

  // ───── التفاعل بالمؤشر ─────
  const stageRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ kind: "corner"; idx: number } | { kind: "brush"; last: Pt } | null>(null);

  const toImg = (e: React.PointerEvent | PointerEvent): Pt => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return [((e.clientX - rect.left) / rect.width) * img!.naturalWidth, ((e.clientY - rect.top) / rect.height) * img!.naturalHeight];
  };

  function applyStroke(a: Pt, b: Pt) {
    if (!cur) return;
    if (tool === "protect") {
      const pc = protectRef.current!;
      const s = pc.width / img!.naturalWidth;
      strokeLine(pc.getContext("2d")!, a, b, brush, s);
      return;
    }
    const m = masksRef.current.get(cur.id)!;
    m.paint(tool === "brush-add" ? "adds" : "erases", (ctx, s) => strokeLine(ctx, a, b, brush, s));
  }

  function recomposeAll() {
    for (const [, m] of masksRef.current) m.compose(protectRef.current ?? undefined);
    setMaskTick((t) => t + 1);
  }

  function onPointerDown(e: React.PointerEvent) {
    if (!img || !cur || compare) return;
    const p = toImg(e);
    (e.target as Element).setPointerCapture?.(e.pointerId);
    if (tool === "quad") {
      const rect = canvasRef.current!.getBoundingClientRect();
      const tol = (28 / rect.width) * img.naturalWidth;
      let best = -1, bd = Infinity;
      cur.quad.forEach((q, i) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; best = i; } });
      if (bd < tol * 2.5) drag.current = { kind: "corner", idx: best };
    } else if (tool === "brush-add" || tool === "brush-erase" || tool === "protect") {
      masksRef.current.get(cur.id)?.snapshot();
      drag.current = { kind: "brush", last: p };
      applyStroke(p, p);
      if (tool === "protect") recomposeAll();
      else { masksRef.current.get(cur.id)!.compose(protectRef.current ?? undefined); setMaskTick((t) => t + 1); }
    } else if (tool === "poly-add" || tool === "poly-erase") {
      setPoly((pp) => [...pp, p]);
    }
  }

  const rafMove = useRef(0);
  function onPointerMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d || !img || !cur) return;
    const p = toImg(e);
    if (d.kind === "corner") {
      const q = [...cur.quad] as Quad;
      q[d.idx] = [Math.max(-img.naturalWidth, Math.min(img.naturalWidth * 2, p[0])), Math.max(-img.naturalHeight, Math.min(img.naturalHeight * 2, p[1]))];
      patch(cur.id, { quad: q, baseFromQuad: true });
    } else {
      applyStroke(d.last, p);
      d.last = p;
      cancelAnimationFrame(rafMove.current);
      rafMove.current = requestAnimationFrame(() => {
        if (tool === "protect") recomposeAll();
        else { masksRef.current.get(cur.id)!.compose(protectRef.current ?? undefined); setMaskTick((t) => t + 1); }
      });
    }
  }
  function onPointerUp() {
    drag.current = null;
  }

  function closePoly() {
    if (!cur || poly.length < 3) { setPoly([]); return; }
    const m = masksRef.current.get(cur.id)!;
    m.snapshot();
    m.paint(tool === "poly-add" ? "adds" : "erases", (ctx, s) => fillPoly(ctx, poly, s));
    m.compose(protectRef.current ?? undefined);
    setPoly([]);
    setMaskTick((t) => t + 1);
  }

  function undo() {
    if (!cur) return;
    if (masksRef.current.get(cur.id)?.popUndo()) recomposeAll();
  }

  // ───── التعرّف الآلي على الأسطح (الحمّام): يستبعد المرايا والمغاسل والمراحيض ─────
  const surfacesRef = useRef<Surface[]>([]);
  surfacesRef.current = surfaces;
  async function detectSurfaces(list = surfacesRef.current) {
    if (!upload) return;
    setBusy(true);
    setStatus("جارٍ التعرف على الجدران والأدوات الصحية…");
    try {
      const regions = list.filter((s) => s.enabled).map((s) => ({ id: s.id, polygon: quadPoints(s.quad) }));
      const r = await fetch("/api/visualizer/segment", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ uploadId: upload.id, regions }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      await Promise.all(
        Object.entries(j.masks as Record<string, string>).map(
          ([id, url]) =>
            new Promise<void>((res) => {
              const im = new Image();
              im.onload = () => {
                const m = masksRef.current.get(id);
                if (m) {
                  m.setBaseImage(im);
                  (m as unknown as { _q?: string })._q = JSON.stringify(list.find((s) => s.id === id)?.quad);
                  m.compose(protectRef.current ?? undefined);
                }
                res();
              };
              im.src = url;
            }),
        ),
      );
      setSurfaces((ss) => ss.map((s) => (j.masks[s.id] ? { ...s, baseFromQuad: false } : s)));
      setMaskTick((t) => t + 1);
      setStatus("تم التعرف على الأسطح — استخدم «حماية عنصر» أو الفرشاة لأي تصحيح");
    } catch (e) {
      setError((e as Error).message || "تعذّر التعرف الآلي");
      setStatus("");
    }
    setBusy(false);
  }

  // ───── اختيار صنف ─────
  function choose(pid: string) {
    if (!cur) return;
    if (zone === "upper" && cur.splitOn) patch(cur.id, { upperId: pid });
    else patch(cur.id, { lowerId: pid });
    if (!triedRef.current.has(pid)) { triedRef.current.add(pid); track("try", pid); }
    setSavedDesign(null);
    setAdded(false);
  }

  // ───── المساحات التقديرية ─────
  const areas = useMemo(() => {
    if (!img) return [] as { surface: Surface; productId: string; role: string; area: number; usage: "floor" | "wall" }[];
    const out: { surface: Surface; productId: string; role: string; area: number; usage: "floor" | "wall" }[] = [];
    for (const s of surfaces) {
      const m = masksRef.current.get(s.id);
      if (!m || !s.enabled || !s.lowerId) continue;
      const Hinv = invert3(squareToQuad(s.quad));
      const a = maskedPlaneArea(m.final, Hinv, img.naturalWidth, s.planeW, s.planeH, s.splitOn && s.upperId ? s.split : null);
      const usage = s.kind === "floor" ? "floor" : "wall";
      out.push({ surface: s, productId: s.lowerId, role: s.splitOn && s.upperId ? `${s.name} — الجزء السفلي` : s.name, area: a.lower, usage });
      if (s.splitOn && s.upperId) out.push({ surface: s, productId: s.upperId, role: `${s.name} — الجزء العلوي`, area: a.upper, usage });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [surfaces, maskTick, img]);

  // ───── الحفظ والمشاركة والطلب ─────
  const toBlob = () => new Promise<Blob>((res) => canvasRef.current!.toBlob((b) => res(b!), "image/jpeg", 0.92));

  async function download() {
    renderNow();
    const b = await toBlob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(b);
    a.download = `ceramic-gallery-${mode}-${Date.now()}.jpg`;
    a.click();
  }
  async function share() {
    renderNow();
    const b = await toBlob();
    const file = new File([b], "ceramic-gallery.jpg", { type: "image/jpeg" });
    const names = areas.map((a) => `${productMap.get(a.productId)?.name} (${productMap.get(a.productId)?.sku})`).join("، ");
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: "تصميمي من سيراميك غاليري", text: names }).catch(() => {});
    } else download();
  }
  async function saveToOrder() {
    setBusy(true);
    renderNow();
    const b = await toBlob();
    const fd = new FormData();
    fd.set("image", b, "design.jpg");
    fd.set("mode", mode === "floor" ? "visualizer-floor" : "visualizer-bathroom");
    fd.set("uploadId", upload!.id);
    fd.set("materials", JSON.stringify(areas.map((a) => ({ productId: a.productId, role: a.role, areaSqm: Math.round(a.area * 100) / 100 }))));
    fd.set("params", JSON.stringify(surfaces.map(({ id, name, quad, planeW, planeH, pattern, rotation, scale, groutMm, groutColor, split, splitOn }) => ({ id, name, quad, planeW, planeH, pattern, rotation, scale, groutMm, groutColor, split, splitOn }))));
    const r = await fetch("/api/designs", { method: "POST", body: fd });
    const j = await r.json();
    setBusy(false);
    if (!r.ok) { setError(j.error); return; }
    cart.addDesign(j.id);
    setSavedDesign(j.id);
    for (const a of areas) {
      const p = productMap.get(a.productId);
      if (p) cart.add(makeCartItem(p, { usage: a.usage, baseSqm: Math.round(a.area * 100) / 100, wastePercent, notes: `${a.role} — من أداة التجربة (مساحة تقديرية)`, source: "visualizer" }));
    }
    setAdded(true);
  }

  // ───── واجهة الرفع ─────
  if (!upload) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="card space-y-5 p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <Camera className="h-8 w-8 text-bronze" />
            <div>
              <h2 className="font-display text-xl font-bold">{mode === "floor" ? "ارفع صورة الغرفة أو الصالة" : "ارفع صورة دورة المياه"}</h2>
              <p className="text-xs text-taupe">صورة واضحة بإضاءة جيدة، والأرضية {mode === "floor" ? "ظاهرة بشكل كبير" : "والجدران ظاهرة"}. الحد الأقصى 12 ميجابايت.</p>
            </div>
          </div>
          <ul className="space-y-1.5 text-xs leading-6 text-graphite">
            <li>• صوّر من مستوى الصدر تقريبًا مع إمالة بسيطة للأسفل.</li>
            <li>• أبعد السجاد الكبير إن أمكن، وتجنّب الصور شديدة الظلمة.</li>
            {mode === "bathroom" && <li>• يفضّل أن تظهر زوايا التقاء الجدران بالأرضية والسقف.</li>}
          </ul>
          <label className="flex items-start gap-3 rounded-xl bg-sand p-4 text-xs leading-6">
            <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>
              أوافق على معالجة صورتي على خوادم سيراميك غاليري لغرض المعاينة فقط. لن تُستخدم الصورة لتدريب أي نموذج ذكاء اصطناعي، ولا تصل الصورة الأصلية لفريق المبيعات إلا إذا وافقت صراحةً عند إرسال الطلب، ولا التصاميم إلا إذا أرفقتها بطلبك، وتُحذف تلقائيًا بعد مدة محددة.{" "}
              <Link href="/privacy" className="underline" target="_blank">سياسة الخصوصية</Link>
            </span>
          </label>
          <label className={`btn-primary w-full cursor-pointer !py-3.5 ${!consent || busy ? "pointer-events-none opacity-50" : ""}`}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            {busy ? status : "اختر صورة أو التقط صورة"}
            <input type="file" accept="image/*" className="hidden" disabled={!consent || busy} onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
          </label>
          {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        </div>
      </div>
    );
  }

  const W = img?.naturalWidth ?? upload.width, H = img?.naturalHeight ?? upload.height;
  const pad = tool === "quad" ? 10 : 0;
  const lowerP = cur?.lowerId ? productMap.get(cur.lowerId) : null;
  const upperP = cur?.upperId ? productMap.get(cur.upperId) : null;
  const pickerUsage = cur?.kind === "floor" ? "floor" : "wall";

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
      {/* المسرح */}
      <div className="space-y-3">
        {glError && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{glError}. جرّب متصفحًا أحدث (Chrome / Safari 15+).</p>}
        <div className="flex flex-wrap items-center gap-1.5">
          {([
            ["view", Eye, "عرض"],
            ["quad", Move, "ضبط المنظور"],
            ["brush-add", Paintbrush, "فرشاة إضافة"],
            ["brush-erase", Eraser, "فرشاة حذف"],
            ["poly-add", Pentagon, "مضلع إضافة"],
            ["poly-erase", Pentagon, "مضلع حذف"],
            ...(mode === "bathroom" ? [["protect", Shield, "حماية عنصر"]] : []),
          ] as [Tool, typeof Eye, string][]).map(([t, Icon, l]) => (
            <button key={t} onClick={() => { setTool(t); setPoly([]); setCompare(false); }} className={`chip !py-1.5 ${tool === t ? "chip-active" : ""}`}>
              <Icon className="h-3.5 w-3.5" /> {l}
            </button>
          ))}
          <button onClick={undo} className="chip !py-1.5" title="تراجع"><Undo2 className="h-3.5 w-3.5" /> تراجع</button>
          {mode === "bathroom" && <button onClick={() => detectSurfaces()} disabled={busy} className="chip !py-1.5 border-bronze text-bronze"><Wand2 className="h-3.5 w-3.5" /> التعرف الآلي على الأدوات الصحية</button>}
          <button onClick={() => { setCompare(!compare); setTool("view"); }} className={`chip !py-1.5 ${compare ? "chip-active" : ""}`}>قبل / بعد</button>
        </div>
        {(tool.startsWith("brush") || tool === "protect") && (
          <div className="flex items-center gap-3 text-xs">
            حجم الفرشاة <input type="range" min={6} max={200} value={brush} onChange={(e) => setBrush(+e.target.value)} className="w-40 accent-bronze" />
            {tool === "protect" && <span className="text-red-700">لوّن فوق المغسلة/المرآة/المرحاض لحمايتها من كل الأسطح</span>}
          </div>
        )}
        {tool.startsWith("poly") && (
          <div className="flex items-center gap-2 text-xs">
            اضغط لإضافة نقاط ({poly.length}) ثم
            <button className="btn-primary btn-sm" onClick={closePoly} disabled={poly.length < 3}>{tool === "poly-add" ? "أضف المنطقة" : "احذف المنطقة"}</button>
            <button className="btn-ghost btn-sm" onClick={() => setPoly([])}>إلغاء</button>
          </div>
        )}

        <div ref={stageRef} className="relative overflow-hidden rounded-2xl bg-ink/90" style={{ padding: `${pad}%` }}>
          <div className="relative" style={{ aspectRatio: `${W}/${H}` }}>
            <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
            <canvas ref={overlayRef} className="pointer-events-none absolute inset-0 h-full w-full" />
            {compare && (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={upload.url} alt="قبل" className="pointer-events-none absolute inset-0 h-full w-full" style={{ clipPath: `inset(0 ${100 - comparePos}% 0 0)` }} />
                <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow" style={{ left: `${comparePos}%` }} />
                <span className="pointer-events-none absolute top-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] text-white">قبل</span>
                <span className="pointer-events-none absolute top-2 right-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] text-white">بعد</span>
                <input dir="ltr" type="range" min={0} max={100} value={comparePos} onChange={(e) => setComparePos(+e.target.value)} className="absolute inset-x-0 bottom-3 mx-auto w-2/3 accent-white" aria-label="قبل وبعد" />
              </>
            )}
            {!compare && (
              <svg
                viewBox={`0 0 ${W} ${H}`}
                className="absolute inset-0 h-full w-full touch-none"
                style={{ overflow: "visible", cursor: tool === "view" ? "default" : "crosshair" }}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
              >
                {tool === "quad" && surfaces.filter((s) => s.enabled).map((s) => {
                  const active = s.id === cur?.id;
                  const d = `M${s.quad.map((p) => p.join(",")).join("L")}Z`;
                  const sw = W / 400;
                  // خط الحد الفاصل للجدار المقسوم
                  let splitLine = null;
                  if (s.splitOn) {
                    const Hm = squareToQuad(s.quad);
                    const t = s.split / s.planeH;
                    const a = [Hm[0] * 0 + Hm[1] * t + Hm[2], Hm[3] * 0 + Hm[4] * t + Hm[5], Hm[6] * 0 + Hm[7] * t + Hm[8]];
                    const b = [Hm[0] + Hm[1] * t + Hm[2], Hm[3] + Hm[4] * t + Hm[5], Hm[6] + Hm[7] * t + Hm[8]];
                    splitLine = <line x1={a[0] / a[2]} y1={a[1] / a[2]} x2={b[0] / b[2]} y2={b[1] / b[2]} stroke="#fff" strokeDasharray={`${sw * 6} ${sw * 4}`} strokeWidth={sw * 1.5} />;
                  }
                  return (
                    <g key={s.id} onPointerDown={() => !active && setSelected(s.id)}>
                      <path d={d} fill={active ? "rgba(165,130,79,.12)" : "rgba(255,255,255,.04)"} stroke={active ? "#a5824f" : "rgba(255,255,255,.6)"} strokeWidth={sw * (active ? 2.5 : 1.2)} />
                      {splitLine}
                      {active && s.quad.map((p, i) => (
                        <g key={i}>
                          <circle cx={p[0]} cy={p[1]} r={sw * 11} fill="rgba(255,255,255,.9)" stroke="#a5824f" strokeWidth={sw * 2.5} />
                          <circle cx={p[0]} cy={p[1]} r={sw * 2.5} fill="#a5824f" />
                        </g>
                      ))}
                      {!active && <text x={(s.quad[0][0] + s.quad[2][0]) / 2} y={(s.quad[0][1] + s.quad[2][1]) / 2} fill="#fff" fontSize={W / 45} textAnchor="middle">{s.name}</text>}
                    </g>
                  );
                })}
                {poly.length > 0 && (
                  <g>
                    <polyline points={poly.map((p) => p.join(",")).join(" ")} fill="rgba(165,130,79,.25)" stroke="#fff" strokeWidth={W / 400} />
                    {poly.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={W / 160} fill="#fff" />)}
                  </g>
                )}
              </svg>
            )}
          </div>
        </div>
        {status && <p className="flex items-center gap-2 text-xs text-taupe">{busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}{status}</p>}
        {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {tool === "quad" && (
          <p className="rounded-xl bg-sand p-3 text-xs leading-6 text-graphite">
            {mode === "floor"
              ? "حرّك النقاط الأربع بحيث توازي أضلاع الشكل خطوط الأرضية في الصورة (مثل التقاء الأرضية بالجدار أو حواف السجاد). كلما كانت الخطوط أدق كان منظور البلاط أكثر واقعية. يمكن وضع النقاط خارج حدود الصورة."
              : "اختر السطح من القائمة ثم اسحب نقاطه الأربع إلى زواياه الحقيقية: السفليتان عند التقاء الجدار بالأرضية والعلويتان عند السقف."}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <button onClick={download} className="btn-ghost"><Download className="h-4 w-4" /> حفظ الصورة</button>
          <button onClick={share} className="btn-ghost"><Share2 className="h-4 w-4" /> مشاركة</button>
          <button onClick={saveToOrder} disabled={busy || areas.length === 0} className="btn-bronze">
            {added ? <Check className="h-4 w-4" /> : <ShoppingBag className="h-4 w-4" />} {added ? "أُضيفت الأصناف والصورة لطلبك" : "أضف الأصناف والتصميم إلى طلبي"}
          </button>
          {added && <Link href="/cart" className="btn-primary">عرض الطلب</Link>}
          <button onClick={() => { setUpload(null); setImg(null); setSurfaces([]); setError(""); setStatus(""); setSavedDesign(null); }} className="btn-ghost"><RotateCcw className="h-4 w-4" /> صورة أخرى</button>
        </div>
        {savedDesign && <p className="text-xs text-emerald-700">تم حفظ التصميم وإرفاقه بطلبك. الكميات مقدّرة من الصورة — راجعها في قائمة الطلب.</p>}
      </div>

      {/* لوحة التحكم */}
      <aside className="space-y-4">
        {mode === "bathroom" && (
          <div className="card space-y-2 p-4">
            <p className="text-xs font-semibold text-taupe">الأسطح</p>
            <div className="grid grid-cols-2 gap-2">
              {surfaces.map((s) => (
                <div key={s.id} className={`flex items-center justify-between rounded-xl border px-2.5 py-2 text-xs ${s.id === cur?.id ? "border-ink bg-ink text-ivory" : "border-stone bg-white"}`}>
                  <button className="flex-1 text-start" onClick={() => { setSelected(s.id); setZone("lower"); }}>{s.name}</button>
                  <input type="checkbox" checked={s.enabled} onChange={(e) => patch(s.id, { enabled: e.target.checked })} title="تفعيل" />
                </div>
              ))}
            </div>
          </div>
        )}

        {cur && (
          <div className="card space-y-4 p-4">
            <div className="flex items-center justify-between">
              <p className="font-semibold">{cur.name}</p>
              {!cur.enabled && <span className="text-xs text-amber-700">غير مفعّل</span>}
            </div>
            {cur.kind === "wall" && (
              <div className="space-y-2 rounded-xl bg-sand p-3">
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={cur.splitOn} onChange={(e) => { patch(cur.id, { splitOn: e.target.checked, upperId: cur.upperId ?? cur.lowerId }); setZone(e.target.checked ? "upper" : "lower"); }} /> تقسيم الجدار (سفلي / علوي)</label>
                {cur.splitOn && (
                  <>
                    <div className="flex gap-2">
                      <button onClick={() => setZone("lower")} className={`chip flex-1 justify-center ${zone === "lower" ? "chip-active" : ""}`}>الجزء السفلي</button>
                      <button onClick={() => setZone("upper")} className={`chip flex-1 justify-center ${zone === "upper" ? "chip-active" : ""}`}>الجزء العلوي</button>
                    </div>
                    <Slider label={`ارتفاع الجزء السفلي: ${cur.split.toFixed(2)} م`} min={0.2} max={cur.planeH - 0.1} step={0.05} value={cur.split} onChange={(v) => patch(cur.id, { split: v })} />
                  </>
                )}
              </div>
            )}
            <SelectedProduct p={zone === "upper" && cur.splitOn ? upperP : lowerP} label={cur.splitOn ? (zone === "upper" ? "صنف الجزء العلوي" : "صنف الجزء السفلي") : "الصنف المختار"} />
            <ProductPicker products={products} usage={pickerUsage} selectedId={(zone === "upper" && cur.splitOn ? cur.upperId : cur.lowerId) ?? undefined} onSelect={choose} />
          </div>
        )}

        {cur && (
          <div className="card space-y-4 p-4">
            <p className="font-semibold">التركيب والتوزيع</p>
            <div className="flex flex-wrap gap-1.5">
              {PATTERNS.map(([p, l]) => <button key={p} onClick={() => patch(cur.id, { pattern: p, ...(p === "herringbone" && cur.pattern !== "herringbone" ? { rotation: 45 } : {}), ...(p !== "herringbone" && cur.pattern === "herringbone" ? { rotation: 0 } : {}) })} className={`chip ${cur.pattern === p ? "chip-active" : ""}`}>{l}</button>)}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[0, 90].map((r) => <button key={r} onClick={() => patch(cur.id, { rotation: r })} className={`chip ${Math.round(cur.rotation) === r ? "chip-active" : ""}`}>{r === 0 ? "اتجاه طولي" : "اتجاه عرضي"}</button>)}
            </div>
            <Slider label={`تدوير دقيق: ${Math.round(cur.rotation)}°`} min={-45} max={135} step={1} value={cur.rotation} onChange={(v) => patch(cur.id, { rotation: v })} />
            <Slider label={`الحجم الظاهري: ×${cur.scale.toFixed(2)}`} min={0.4} max={2.5} step={0.05} value={cur.scale} onChange={(v) => patch(cur.id, { scale: v })} />
            <Slider label={`عرض الفاصل (الترويب): ${cur.groutMm} مم`} min={0} max={10} step={0.5} value={cur.groutMm} onChange={(v) => patch(cur.id, { groutMm: v })} />
            <div className="flex items-center gap-2 text-xs">
              لون الفاصل:
              {GROUTS.map(([c, l]) => <button key={c} title={l} onClick={() => patch(cur.id, { groutColor: c })} className={`h-6 w-6 rounded-full border-2 ${cur.groutColor === c ? "border-bronze" : "border-stone"}`} style={{ background: c }} />)}
            </div>
            <Slider label={`الحفاظ على إضاءة وظلال الصورة: ${Math.round(cur.light * 100)}%`} min={0} max={1} step={0.05} value={cur.light} onChange={(v) => patch(cur.id, { light: v })} />
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={cur.vary} onChange={(e) => patch(cur.id, { vary: e.target.checked })} /> تنويع اتجاه العروق بين البلاطات (أكثر واقعية)</label>
            <details className="rounded-xl bg-sand p-3 text-xs">
              <summary className="cursor-pointer font-semibold">أبعاد المنطقة المحددة (للمقياس الحقيقي)</summary>
              <p className="my-2 leading-6 text-graphite">أبعاد الشكل الرباعي على أرض الواقع. ضبطها يجعل حجم البلاط وحساب المساحة أدق.</p>
              <Slider label={`${cur.kind === "floor" ? "العرض" : "عرض الجدار"}: ${cur.planeW.toFixed(1)} م`} min={0.5} max={15} step={0.1} value={cur.planeW} onChange={(v) => patch(cur.id, { planeW: v })} />
              <Slider label={`${cur.kind === "floor" ? "العمق" : "ارتفاع الجدار"}: ${cur.planeH.toFixed(1)} م`} min={0.5} max={15} step={0.1} value={cur.planeH} onChange={(v) => patch(cur.id, { planeH: v })} />
            </details>
            {mode === "floor" && (
              <button className="btn-ghost btn-sm w-full" onClick={() => { masksRef.current.get(cur.id)?.resetEdits(); recomposeAll(); }}><Wand2 className="h-3.5 w-3.5" /> إلغاء التعديلات اليدوية والعودة للتعرف الآلي</button>
            )}
          </div>
        )}

        {areas.length > 0 && (
          <div className="card space-y-2 p-4 text-xs">
            <p className="font-semibold text-sm">الأصناف المستخدمة والمساحة التقديرية</p>
            {areas.map((a, i) => {
              const p = productMap.get(a.productId)!;
              return (
                <div key={i} className="flex items-center justify-between gap-2 border-b border-stone/60 py-1.5 last:border-0">
                  <span>{a.role}: <b>{p.name}</b> <span dir="ltr" className="font-mono text-taupe">{p.sku}</span></span>
                  <span className="shrink-0">≈ {a.area.toFixed(1)} م²</span>
                </div>
              );
            })}
            <p className="text-[11px] leading-5 text-taupe">المساحة تقديرية من الصورة وتعتمد على أبعاد المنطقة المحددة. استخدم <Link href="/calculator" className="underline">حاسبة الكميات</Link> للحساب الدقيق.</p>
          </div>
        )}
      </aside>
    </div>
  );
}

function Slider({ label, min, max, step, value, onChange }: { label: string; min: number; max: number; step: number; value: number; onChange: (v: number) => void }) {
  return (
    <label className="block text-xs">
      <span className="mb-1 block text-graphite">{label}</span>
      <input dir="ltr" type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} className="w-full accent-bronze" />
    </label>
  );
}

function SelectedProduct({ p, label }: { p: ProductDTO | null | undefined; label: string }) {
  if (!p) return <p className="text-xs text-taupe">اختر صنفًا من القائمة</p>;
  return (
    <div className="flex items-center gap-3 rounded-xl border border-stone p-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={p.thumb} alt="" className="h-14 w-14 rounded-lg object-cover" />
      <div className="min-w-0 text-xs">
        <p className="text-[10px] text-taupe">{label}</p>
        <p className="truncate font-semibold">{p.name}</p>
        <p className="text-taupe">{p.brand.name} · {p.size.label} · <span dir="ltr" className="font-mono">{p.sku}</span></p>
        {!p.hasTexture && <p className="text-[10px] text-amber-700">لا توجد صورة خامة مخصصة لهذا الصنف — المعاينة تقريبية</p>}
      </div>
      <Link href={`/products/${p.id}`} target="_blank" className="ms-auto shrink-0 text-[11px] underline">التفاصيل</Link>
    </div>
  );
}
