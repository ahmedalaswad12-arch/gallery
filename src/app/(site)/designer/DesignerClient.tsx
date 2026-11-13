"use client";
import { useState } from "react";
import Link from "next/link";
import { Sparkles, Loader2, RefreshCw, ShoppingBag, Check, Upload, Info, Download } from "lucide-react";
import type { ProductDTO } from "@/lib/products";
import { ProductPicker } from "@/components/visualizer/ProductPicker";
import { cart } from "@/lib/cart";
import { makeCartItem } from "@/lib/cart-helpers";

const STYLES = [
  ["modern", "مودرن", "خطوط نظيفة ومغسلة معلقة"],
  ["classic", "كلاسيك", "مرآة بإطار ولمسات نحاسية"],
  ["luxury", "فندقي فاخر", "إضاءة درامية ولمسات ذهبية"],
  ["marble", "رخام طبيعي", "رخام فاتح وإضاءة ناعمة"],
  ["minimal", "Minimalist", "أسطح ممتدة وأقل عناصر"],
  ["warm", "تصميم دافئ", "ألوان ترابية وإضاءة دافئة"],
] as const;

type Role = "floor" | "wallMain" | "wallFeature" | "shower";
const ROLES: [Role, string, "floor" | "wall"][] = [
  ["floor", "الأرضية", "floor"],
  ["wallMain", "الجدران الرئيسية", "wall"],
  ["wallFeature", "الجدار المميز (خلف المغسلة)", "wall"],
  ["shower", "جدران الدش", "wall"],
];

type Result = {
  id: string; image: string; provider: string; generative: boolean; room: { length: number; width: number; height: number };
  materials: { productId: string; role: Role; roleLabel: string; areaSqm: number; totalSqm: number; tiles: number; boxes: number | null; product: ProductDTO }[];
};

export function DesignerClient({ products, colors, wastePercent, generative, limit }: { products: ProductDTO[]; colors: { name: string; hex: string }[]; wastePercent: number; generative: boolean; limit: number }) {
  const [style, setStyle] = useState<string>("modern");
  const [picked, setPicked] = useState<string[]>([]);
  const [room, setRoom] = useState({ length: 2.5, width: 2, height: 2.8 });
  const [mats, setMats] = useState<Record<Role, string>>({ floor: "", wallMain: "", wallFeature: "", shower: "" });
  const [openRole, setOpenRole] = useState<Role | null>(null);
  const [consent, setConsent] = useState(false);
  const [upload, setUpload] = useState<{ id: string; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [added, setAdded] = useState<string | null>(null);
  const pmap = new Map(products.map((p) => [p.id, p]));
  const cur = results[0];

  async function onFile(f: File) {
    setError("");
    const fd = new FormData();
    fd.set("file", f);
    fd.set("consent", String(consent));
    fd.set("purpose", "DESIGNER");
    const r = await fetch("/api/visualizer/upload", { method: "POST", body: fd });
    const j = await r.json();
    if (!r.ok) return setError(j.error);
    setUpload({ id: j.id, url: j.url });
  }

  async function generate(override?: Partial<Record<Role, string>>) {
    setBusy(true);
    setError("");
    setAdded(null);
    const materials = { ...mats, ...override };
    const r = await fetch("/api/designer/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ style, colors: picked, room, materials, uploadId: upload?.id }),
    });
    const j = await r.json().catch(() => ({ error: "خطأ في الاتصال" }));
    setBusy(false);
    if (!r.ok) return setError(j.error);
    setResults((rs) => [j, ...rs].slice(0, 6));
    // تثبيت الأصناف المختارة ليُعاد التوليد بنفس المواد عند استبدال صنف واحد
    const next = { ...materials } as Record<Role, string>;
    for (const m of j.materials as Result["materials"]) next[m.role] = m.productId;
    setMats(next);
    setTimeout(() => document.getElementById("result")?.scrollIntoView({ behavior: "smooth" }), 50);
  }

  function addAll() {
    if (!cur) return;
    cart.addDesign(cur.id);
    for (const m of cur.materials) {
      cart.add(makeCartItem(m.product, { usage: m.role === "floor" ? "floor" : "wall", baseSqm: m.areaSqm, wastePercent, notes: `${m.roleLabel} — من مصمم الحمامات (مساحة تقديرية لحمام ${cur.room.length}×${cur.room.width} م)`, source: "designer" }));
    }
    setAdded(cur.id);
  }

  return (
    <div className="space-y-8">
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card space-y-4 p-5">
          <h2 className="font-semibold">١. صورة دورة المياه الحالية <span className="text-xs font-normal text-taupe">(اختياري{generative ? " — يُبنى التصميم على صورتك" : ""})</span></h2>
          {upload ? (
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={upload.url} alt="" className="h-20 w-28 rounded-xl object-cover" />
              <button className="btn-ghost btn-sm" onClick={() => setUpload(null)}>إزالة</button>
            </div>
          ) : (
            <>
              <label className="flex items-start gap-2 text-xs leading-6"><input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> أوافق على معالجة الصورة لغرض التصميم فقط، ولن تُستخدم لتدريب أي نموذج. <Link href="/privacy" className="underline">الخصوصية</Link></label>
              <label className={`btn-ghost cursor-pointer ${!consent ? "pointer-events-none opacity-50" : ""}`}><Upload className="h-4 w-4" /> ارفع صورة<input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} /></label>
            </>
          )}
          <h2 className="pt-2 font-semibold">٢. أبعاد دورة المياه (متر)</h2>
          <div className="grid grid-cols-3 gap-3">
            {([["length", "الطول"], ["width", "العرض"], ["height", "الارتفاع"]] as const).map(([k, l]) => (
              <div key={k}><label className="label">{l}</label><input className="input" inputMode="decimal" value={room[k]} onChange={(e) => setRoom({ ...room, [k]: parseFloat(e.target.value) || 0 })} /></div>
            ))}
          </div>
        </section>
        <section className="card space-y-4 p-5">
          <h2 className="font-semibold">٣. نمط التصميم</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {STYLES.map(([k, l, d]) => (
              <button key={k} onClick={() => setStyle(k)} className={`rounded-xl border p-3 text-start transition ${style === k ? "border-ink bg-ink text-ivory" : "border-stone bg-white hover:border-taupe"}`}>
                <p className="text-sm font-semibold">{l}</p>
                <p className={`text-[11px] ${style === k ? "text-stone" : "text-taupe"}`}>{d}</p>
              </button>
            ))}
          </div>
          <h2 className="pt-2 font-semibold">٤. الألوان المفضلة</h2>
          <div className="flex flex-wrap gap-2">
            {colors.map((c) => (
              <button key={c.name} onClick={() => setPicked((p) => (p.includes(c.name) ? p.filter((x) => x !== c.name) : [...p, c.name]))} className={`chip !py-1.5 ${picked.includes(c.name) ? "chip-active" : ""}`}>
                <span className="h-3.5 w-3.5 rounded-full border border-black/10" style={{ background: c.hex }} /> {c.name}
              </button>
            ))}
          </div>
        </section>
      </div>

      <section className="card space-y-4 p-5">
        <h2 className="font-semibold">٥. أصناف الأرضيات والجدران <span className="text-xs font-normal text-taupe">— اتركها «تلقائي» ليختار النظام من أصناف المعرض المناسبة للنمط والألوان</span></h2>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {ROLES.map(([role, label]) => {
            const p = mats[role] && mats[role] !== "none" ? pmap.get(mats[role]) : null;
            return (
              <div key={role} className={`rounded-2xl border p-3 ${openRole === role ? "border-bronze" : "border-stone"}`}>
                <p className="mb-2 text-xs font-semibold text-taupe">{label}</p>
                {p ? (
                  <div className="flex items-center gap-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.thumb} alt="" className="h-12 w-12 rounded-lg object-cover" />
                    <div className="min-w-0 text-xs"><p className="truncate font-semibold">{p.name}</p><p dir="ltr" className="text-end font-mono text-taupe">{p.sku}</p></div>
                  </div>
                ) : (
                  <p className="text-sm">{mats[role] === "none" ? "بدون" : "تلقائي ✨"}</p>
                )}
                <div className="mt-2 flex flex-wrap gap-1">
                  <button className="chip" onClick={() => setOpenRole(openRole === role ? null : role)}>{openRole === role ? "إغلاق" : "اختيار صنف"}</button>
                  <button className="chip" onClick={() => setMats({ ...mats, [role]: "" })}>تلقائي</button>
                  {(role === "wallFeature" || role === "shower") && <button className="chip" onClick={() => setMats({ ...mats, [role]: "none" })}>بدون</button>}
                </div>
              </div>
            );
          })}
        </div>
        {openRole && (
          <div className="rounded-2xl bg-sand p-3">
            <ProductPicker products={products} usage={openRole === "floor" ? "floor" : "wall"} selectedId={mats[openRole]} onSelect={(id) => { setMats({ ...mats, [openRole]: id }); setOpenRole(null); }} />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button onClick={() => generate()} disabled={busy} className="btn-bronze !px-8 !py-3.5">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} {busy ? "جارٍ إنشاء التصميم…" : "إنشاء التصميم"}
          </button>
          <span className="flex items-center gap-1 text-xs text-taupe"><Info className="h-3.5 w-3.5" /> {generative ? `تصميم بالذكاء الاصطناعي (حتى ${limit} تصاميم يوميًا)` : "وضع المعاينة المفاهيمية: تصور ثلاثي الأبعاد بخامات الأصناف الحقيقية (يمكن تفعيل التوليد بالذكاء الاصطناعي من الإعدادات)"}</span>
        </div>
        {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      </section>

      {cur && (
        <section id="result" className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-3">
            <div className="relative overflow-hidden rounded-3xl bg-sand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={cur.image} alt="التصميم المقترح" className="w-full" />
              <span className="absolute top-3 start-3 rounded-full bg-black/60 px-3 py-1 text-xs text-white">{cur.generative ? "تصور بالذكاء الاصطناعي — تقريبي" : "معاينة مفاهيمية بخامات حقيقية"}</span>
            </div>
            <p className="text-[11px] leading-5 text-taupe">الصورة تصور تقريبي. المرجع المعتمد هو قائمة الأصناف أدناه — كلها أصناف حقيقية من المعرض بأكوادها. قد تختلف الأدوات الصحية والإكسسوارات في الصورة عن المتوفر.</p>
            <div className="flex flex-wrap gap-2">
              <a href={cur.image} download className="btn-ghost"><Download className="h-4 w-4" /> حفظ الصورة</a>
              <button onClick={() => generate()} disabled={busy} className="btn-ghost"><RefreshCw className="h-4 w-4" /> إعادة الإنشاء</button>
            </div>
            {results.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pt-2">
                {results.slice(1).map((r) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={r.id} src={r.image} alt="" className="h-20 cursor-pointer rounded-xl opacity-80 hover:opacity-100" onClick={() => setResults((rs) => [r, ...rs.filter((x) => x.id !== r.id)])} />
                ))}
              </div>
            )}
          </div>
          <div className="card space-y-3 p-5">
            <h3 className="font-semibold">أصناف البورسلان المستخدمة</h3>
            {cur.materials.map((m) => (
              <div key={m.role} className="space-y-2 rounded-2xl border border-stone p-3">
                <div className="flex gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={m.product.thumb} alt="" className="h-16 w-16 rounded-lg object-cover" />
                  <div className="min-w-0 flex-1 text-xs leading-5">
                    <p className="text-[11px] font-semibold text-bronze">{m.roleLabel}</p>
                    <Link href={`/products/${m.product.id}`} target="_blank" className="font-semibold hover:underline">{m.product.name}</Link>
                    <p className="text-taupe">{m.product.brand.name} · {m.product.size.label} سم</p>
                    <p>الكود: <span dir="ltr" className="font-mono">{m.product.sku}</span>{m.product.refCode && <> · <span dir="ltr" className="font-mono">{m.product.refCode}</span></>}</p>
                  </div>
                </div>
                <p className="rounded-lg bg-sand px-2 py-1.5 text-[11px]">المساحة التقديرية: <b>{m.areaSqm} م²</b> · مع الهدر {wastePercent}%: <b>{m.totalSqm} م²</b> · {m.tiles} بلاطة{m.boxes != null && ` · ${m.boxes} كرتون`}</p>
                <button className="text-[11px] text-bronze underline" onClick={() => setOpenRole(m.role)}>استبدال هذا الصنف وإعادة التصميم</button>
                {openRole === m.role && (
                  <ProductPicker products={products} usage={m.role === "floor" ? "floor" : "wall"} selectedId={m.productId} onSelect={(id) => { setOpenRole(null); generate({ [m.role]: id }); }} />
                )}
              </div>
            ))}
            <button onClick={addAll} className="btn-primary w-full">{added === cur.id ? <Check className="h-4 w-4" /> : <ShoppingBag className="h-4 w-4" />} {added === cur.id ? "أُضيفت كل الأصناف والتصميم إلى طلبك" : "أضف كل الأصناف إلى قائمة الطلب"}</button>
            {added === cur.id && <Link href="/cart" className="btn-ghost w-full">الذهاب إلى قائمة الطلب</Link>}
          </div>
        </section>
      )}
    </div>
  );
}
