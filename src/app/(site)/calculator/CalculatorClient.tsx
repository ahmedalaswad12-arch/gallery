"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Plus, Trash2, ShoppingBag, Check } from "lucide-react";
import type { ProductDTO } from "@/lib/products";
import { areaOf, computeQuantity, round2, type AreaInput } from "@/lib/quantity";
import { ProductPicker } from "@/components/visualizer/ProductPicker";
import { cart } from "@/lib/cart";
import { makeCartItem } from "@/lib/cart-helpers";

type Opening = { width: string; height: string; count: string; label: string };
type Space =
  | { id: number; kind: "floor"; mode: "dims" | "area"; label: string; length: string; width: string; area: string }
  | { id: number; kind: "wall"; label: string; height: string; width: string; openings: Opening[] };

const n = (s: string) => parseFloat(String(s).replace(",", ".")) || 0;
let seq = 1;

export function CalculatorClient({ products, initialProductId, wastePercent, currency }: { products: ProductDTO[]; initialProductId?: string; wastePercent: number; currency: string }) {
  const [productId, setProductId] = useState(initialProductId && products.some((p) => p.id === initialProductId) ? initialProductId : "");
  const [usage, setUsage] = useState<"floor" | "wall">("floor");
  const [spaces, setSpaces] = useState<Space[]>([{ id: seq++, kind: "floor", mode: "dims", label: "غرفة 1", length: "5", width: "4", area: "" }]);
  const [customSize, setCustomSize] = useState({ w: "60", l: "60" });
  const [added, setAdded] = useState(false);
  const p = products.find((x) => x.id === productId);
  const tileW = p ? p.size.widthCm : n(customSize.w);
  const tileL = p ? p.size.lengthCm : n(customSize.l);

  const rows = useMemo(
    () =>
      spaces.map((s) => {
        const input: AreaInput =
          s.kind === "floor"
            ? s.mode === "dims" ? { kind: "floor", mode: "dims", length: n(s.length), width: n(s.width) } : { kind: "floor", mode: "area", area: n(s.area) }
            : { kind: "wall", height: n(s.height), width: n(s.width), openings: s.openings.map((o) => ({ width: n(o.width), height: n(o.height), count: n(o.count) || 1 })) };
        return { s, area: round2(areaOf(input)) };
      }),
    [spaces],
  );
  const base = round2(rows.reduce((a, r) => a + r.area, 0));
  const q = computeQuantity({ baseSqm: base, tileWidthCm: tileW, tileLengthCm: tileL, wastePercent, tilesPerBox: p?.tilesPerBox, sqmPerBox: p?.sqmPerBox });
  const set = (id: number, patch: Partial<Space>) => setSpaces((ss) => ss.map((s) => (s.id === id ? ({ ...s, ...patch } as Space) : s)));

  function switchUsage(u: "floor" | "wall") {
    setUsage(u);
    setSpaces(u === "floor" ? [{ id: seq++, kind: "floor", mode: "dims", label: "غرفة 1", length: "", width: "", area: "" }] : [{ id: seq++, kind: "wall", label: "جدار 1", height: "3", width: "", openings: [] }]);
    setAdded(false);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <div className="space-y-5">
        <section className="card space-y-3 p-5">
          <h2 className="font-semibold">١. الصنف</h2>
          {p ? (
            <div className="flex items-center gap-3 rounded-xl border border-stone p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.thumb} alt="" className="h-14 w-14 rounded-lg object-cover" />
              <div className="flex-1 text-xs"><p className="font-semibold">{p.name}</p><p className="text-taupe">{p.brand.name} · {p.size.label} سم · <span dir="ltr" className="font-mono">{p.sku}</span>{p.tilesPerBox ? ` · ${p.tilesPerBox} بلاطة/كرتون` : ""}</p></div>
              <button className="chip" onClick={() => setProductId("")}>تغيير</button>
            </div>
          ) : (
            <>
              <ProductPicker products={products} onSelect={(id) => { setProductId(id); setAdded(false); }} />
              <p className="text-xs text-taupe">أو احسب بمقاس مخصص بدون اختيار صنف:</p>
              <div className="flex items-center gap-2 text-sm">
                <input className="input !w-24" inputMode="decimal" value={customSize.w} onChange={(e) => setCustomSize({ ...customSize, w: e.target.value })} /> ×
                <input className="input !w-24" inputMode="decimal" value={customSize.l} onChange={(e) => setCustomSize({ ...customSize, l: e.target.value })} /> سم
              </div>
            </>
          )}
        </section>

        <section className="card space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">٢. المساحات</h2>
            <div className="flex gap-2">
              <button onClick={() => switchUsage("floor")} className={`chip !py-1.5 ${usage === "floor" ? "chip-active" : ""}`}>أرضيات</button>
              <button onClick={() => switchUsage("wall")} className={`chip !py-1.5 ${usage === "wall" ? "chip-active" : ""}`}>جدران</button>
            </div>
          </div>
          {rows.map(({ s, area }) => (
            <div key={s.id} className="space-y-3 rounded-2xl border border-stone p-4">
              <div className="flex items-center gap-2">
                <input className="input !w-40 !py-1.5" value={s.label} onChange={(e) => set(s.id, { label: e.target.value })} />
                <span className="ms-auto text-sm font-semibold">{area} م²</span>
                {spaces.length > 1 && <button onClick={() => setSpaces((ss) => ss.filter((x) => x.id !== s.id))} title="حذف"><Trash2 className="h-4 w-4 text-red-600" /></button>}
              </div>
              {s.kind === "floor" ? (
                <>
                  <div className="flex gap-2">
                    <button onClick={() => set(s.id, { mode: "dims" })} className={`chip ${s.mode === "dims" ? "chip-active" : ""}`}>الطول × العرض</button>
                    <button onClick={() => set(s.id, { mode: "area" })} className={`chip ${s.mode === "area" ? "chip-active" : ""}`}>المساحة مباشرة</button>
                  </div>
                  {s.mode === "dims" ? (
                    <div className="grid grid-cols-2 gap-3">
                      <div><label className="label">الطول (م)</label><input className="input" inputMode="decimal" value={s.length} onChange={(e) => set(s.id, { length: e.target.value })} /></div>
                      <div><label className="label">العرض (م)</label><input className="input" inputMode="decimal" value={s.width} onChange={(e) => set(s.id, { width: e.target.value })} /></div>
                    </div>
                  ) : (
                    <div><label className="label">المساحة (م²)</label><input className="input" inputMode="decimal" value={s.area} onChange={(e) => set(s.id, { area: e.target.value })} /></div>
                  )}
                </>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div><label className="label">ارتفاع الجدار (م)</label><input className="input" inputMode="decimal" value={s.height} onChange={(e) => set(s.id, { height: e.target.value })} /></div>
                    <div><label className="label">عرض الجدار (م)</label><input className="input" inputMode="decimal" value={s.width} onChange={(e) => set(s.id, { width: e.target.value })} /></div>
                  </div>
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-taupe">خصم الأبواب والنوافذ</p>
                    {s.openings.map((o, i) => (
                      <div key={i} className="flex flex-wrap items-center gap-2 text-xs">
                        <select className="input !w-24 !py-1.5" value={o.label} onChange={(e) => set(s.id, { openings: s.openings.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })}><option>باب</option><option>نافذة</option><option>فتحة</option></select>
                        عرض <input className="input !w-16 !py-1.5" inputMode="decimal" value={o.width} onChange={(e) => set(s.id, { openings: s.openings.map((x, j) => (j === i ? { ...x, width: e.target.value } : x)) })} />
                        × ارتفاع <input className="input !w-16 !py-1.5" inputMode="decimal" value={o.height} onChange={(e) => set(s.id, { openings: s.openings.map((x, j) => (j === i ? { ...x, height: e.target.value } : x)) })} />
                        × العدد <input className="input !w-14 !py-1.5" inputMode="numeric" value={o.count} onChange={(e) => set(s.id, { openings: s.openings.map((x, j) => (j === i ? { ...x, count: e.target.value } : x)) })} />
                        <button onClick={() => set(s.id, { openings: s.openings.filter((_, j) => j !== i) })}><Trash2 className="h-3.5 w-3.5 text-red-600" /></button>
                      </div>
                    ))}
                    <div className="flex gap-2">
                      <button className="chip" onClick={() => set(s.id, { openings: [...s.openings, { label: "باب", width: "0.9", height: "2.1", count: "1" }] })}>+ باب</button>
                      <button className="chip" onClick={() => set(s.id, { openings: [...s.openings, { label: "نافذة", width: "1.2", height: "1.2", count: "1" }] })}>+ نافذة</button>
                    </div>
                  </div>
                </>
              )}
            </div>
          ))}
          <button
            className="btn-ghost btn-sm"
            onClick={() => setSpaces((ss) => [...ss, usage === "floor" ? { id: seq++, kind: "floor", mode: "dims", label: `غرفة ${ss.length + 1}`, length: "", width: "", area: "" } : { id: seq++, kind: "wall", label: `جدار ${ss.length + 1}`, height: "3", width: "", openings: [] }])}
          >
            <Plus className="h-4 w-4" /> {usage === "floor" ? "إضافة غرفة / مساحة" : "إضافة جدار"}
          </button>
        </section>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
        <div className="card space-y-3 p-5">
          <h2 className="font-semibold">النتيجة</h2>
          <dl className="space-y-2 text-sm">
            <Row k="المساحة الأساسية" v={`${q.baseSqm} م²`} />
            <Row k={`الهدر والقص (${wastePercent}%)`} v={`${q.wasteSqm} م²`} />
            <Row k="إجمالي الكمية المطلوبة" v={`${q.totalSqm} م²`} strong />
            <Row k={`مساحة البلاطة (${tileW}×${tileL} سم)`} v={`${q.tileSqm} م²`} />
            <Row k="عدد البلاطات" v={`${q.tiles} بلاطة`} strong />
            {q.boxes != null ? <Row k="عدد الكراتين" v={`${q.boxes} كرتون (${q.boxSqm} م²)`} strong /> : <p className="text-xs text-taupe">عدد البلاطات في الكرتون غير مسجل لهذا الصنف.</p>}
            {p?.price != null && <Row k="التكلفة التقديرية" v={`${Math.round((q.boxSqm ?? q.totalSqm) * p.price).toLocaleString("en")} ${currency}`} />}
          </dl>
          <details className="text-[11px] leading-6 text-taupe">
            <summary className="cursor-pointer">طريقة الحساب</summary>
            الكمية مع الهدر = المساحة × {(1 + wastePercent / 100).toFixed(2)} · عدد البلاطات = تقريب (الكمية ÷ مساحة البلاطة) للأعلى · الكراتين = تقريب (البلاطات ÷ بلاطات الكرتون) للأعلى.
          </details>
          <button
            disabled={!p || base <= 0}
            className="btn-primary w-full"
            onClick={() => {
              if (!p) return;
              cart.add(makeCartItem(p, { usage, baseSqm: base, wastePercent, notes: rows.map((r) => `${r.s.label}: ${r.area} م²`).join("، "), source: "calculator" }));
              setAdded(true);
            }}
          >
            {added ? <Check className="h-4 w-4" /> : <ShoppingBag className="h-4 w-4" />} {added ? "أُضيف إلى الطلب" : p ? "أضف إلى قائمة الطلب" : "اختر صنفًا لإضافته للطلب"}
          </button>
          {added && <Link className="btn-ghost w-full" href="/cart">عرض قائمة الطلب</Link>}
        </div>
      </aside>
    </div>
  );
}

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return <div className={`flex justify-between gap-3 border-b border-stone/60 pb-2 ${strong ? "font-bold" : ""}`}><dt className="text-graphite">{k}</dt><dd>{v}</dd></div>;
}
