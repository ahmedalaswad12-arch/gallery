"use client";
import { useState } from "react";
import Link from "next/link";
import { Trash2, Send, CheckCircle2, Loader2 } from "lucide-react";
import { cart, useCart, type CartItem } from "@/lib/cart";
import { computeQuantity } from "@/lib/quantity";
import { PROJECT_TYPES, REQUEST_TYPES } from "@/lib/labels";

const SOURCE: Record<string, string> = { catalog: "من الكتالوج", calculator: "من الحاسبة", visualizer: "من أداة التجربة", designer: "من مصمم الحمامات" };

export function CartClient({ wastePercent, currency }: { wastePercent: number; currency: string }) {
  const { items, designIds } = useCart();
  const [form, setForm] = useState({ customerName: "", phone: "", city: "", projectLocation: "", projectType: "house", requestType: "quote", notes: "", shareOriginalPhotos: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<number | null>(null);

  function setArea(i: CartItem, v: string) {
    const a = parseFloat(v.replace(",", ".")) || 0;
    const q = computeQuantity({ baseSqm: a, tileWidthCm: i.widthCm, tileLengthCm: i.lengthCm, wastePercent, tilesPerBox: i.tilesPerBox, sqmPerBox: i.sqmPerBox });
    cart.update(i.key, { baseSqm: a, wasteSqm: q.wasteSqm, totalSqm: q.totalSqm, tiles: q.tiles, boxes: q.boxes, wastePercent });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const r = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, designIds, items: items.map((i) => ({ productId: i.productId, usage: i.usage, baseSqm: i.baseSqm, notes: i.notes, source: i.source })) }),
    });
    const j = await r.json().catch(() => ({ error: "خطأ في الاتصال" }));
    setBusy(false);
    if (!r.ok) return setError(j.error);
    cart.clear();
    setDone(j.number);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (done)
    return (
      <div className="card mx-auto max-w-xl space-y-4 p-10 text-center">
        <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-600" />
        <h2 className="font-display text-2xl font-bold">تم إرسال طلبك بنجاح</h2>
        <p className="text-sm text-graphite">رقم طلبك: <b>#{done}</b>. سيتواصل معك فريق المبيعات قريبًا.</p>
        <Link href="/products" className="btn-primary">متابعة التصفح</Link>
      </div>
    );

  if (!items.length)
    return (
      <div className="card mx-auto max-w-xl space-y-4 p-10 text-center">
        <p className="text-taupe">قائمة طلباتك فارغة.</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Link href="/products" className="btn-primary">تصفح المنتجات</Link>
          <Link href="/calculator" className="btn-ghost">حاسبة الكميات</Link>
        </div>
      </div>
    );

  // السعر على أساس الكراتين الكاملة (ما يُشترى فعليًا)
  const buySqm = (i: CartItem) => computeQuantity({ baseSqm: i.baseSqm, tileWidthCm: i.widthCm, tileLengthCm: i.lengthCm, wastePercent, tilesPerBox: i.tilesPerBox, sqmPerBox: i.sqmPerBox }).boxSqm ?? i.totalSqm;
  const total = items.reduce((a, i) => a + (i.price != null ? i.price * buySqm(i) : 0), 0);
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_400px]">
      <div className="space-y-3">
        {items.map((i) => (
          <div key={i.key} className="card flex flex-col gap-4 p-4 sm:flex-row">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={i.thumb} alt="" className="h-24 w-24 shrink-0 rounded-xl object-cover" />
            <div className="min-w-0 flex-1 space-y-2 text-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <Link href={`/products/${i.productId}`} className="font-semibold hover:underline">{i.name}</Link>
                  <p className="text-xs text-taupe">{i.brandName} · الكود <span dir="ltr" className="font-mono">{i.sku}</span> · {i.sizeLabel} سم · {SOURCE[i.source]}</p>
                </div>
                <button onClick={() => cart.remove(i.key)} title="حذف"><Trash2 className="h-4 w-4 text-red-600" /></button>
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <div className="flex gap-1">
                  {(["floor", "wall"] as const).map((u) => <button key={u} onClick={() => cart.update(i.key, { usage: u })} className={`chip ${i.usage === u ? "chip-active" : ""}`}>{u === "floor" ? "أرضية" : "جدار"}</button>)}
                </div>
                <label className="text-xs">المساحة (م²)<input className="input mt-1 !w-28 !py-1.5" inputMode="decimal" defaultValue={i.baseSqm || ""} onChange={(e) => setArea(i, e.target.value)} /></label>
                {i.baseSqm > 0 ? (
                  <p className="rounded-lg bg-sand px-3 py-1.5 text-xs">+ هدر {i.wastePercent}% ({i.wasteSqm} م²) = <b>{i.totalSqm} م²</b> · {i.tiles} بلاطة{i.boxes != null && <> · <b>{i.boxes} كرتون</b></>}{i.price != null && <> · ≈ {Math.round(i.price * buySqm(i)).toLocaleString("en")} {currency}</>}</p>
                ) : (
                  <p className="text-xs text-amber-700">أدخل المساحة أو اتركها ليحددها فريق المبيعات</p>
                )}
              </div>
              <input className="input !py-1.5 text-xs" placeholder="ملاحظات على هذا الصنف" defaultValue={i.notes} onChange={(e) => cart.update(i.key, { notes: e.target.value })} />
            </div>
          </div>
        ))}
        {designIds.length > 0 && (
          <div className="card flex items-center justify-between p-4 text-sm">
            <span>تصاميم مرفقة بالطلب: <b>{designIds.length}</b></span>
            <button className="text-xs text-red-700 underline" onClick={() => designIds.forEach((d) => cart.removeDesign(d))}>إزالة التصاميم</button>
          </div>
        )}
        {total > 0 && <p className="text-sm text-graphite">الإجمالي التقديري (للأصناف ذات السعر المعلن): <b>{Math.round(total).toLocaleString("en")} {currency}</b> — السعر النهائي يحدده عرض السعر.</p>}
      </div>

      <form onSubmit={submit} className="card h-fit space-y-3 p-5 lg:sticky lg:top-20">
        <h2 className="font-semibold">بيانات الطلب</h2>
        <div><label className="label">الاسم *</label><input required className="input" value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} /></div>
        <div><label className="label">رقم الجوال *</label><input required className="input" dir="ltr" inputMode="tel" placeholder="05xxxxxxxx" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
        <div><label className="label">المدينة *</label><input required className="input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></div>
        <div><label className="label">موقع المشروع (اختياري)</label><input className="input" placeholder="الحي أو رابط الموقع" value={form.projectLocation} onChange={(e) => setForm({ ...form, projectLocation: e.target.value })} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">نوع المشروع</label><select className="input" value={form.projectType} onChange={(e) => setForm({ ...form, projectType: e.target.value })}>{Object.entries(PROJECT_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <div><label className="label">نوع الطلب</label><select className="input" value={form.requestType} onChange={(e) => setForm({ ...form, requestType: e.target.value })}>{Object.entries(REQUEST_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        </div>
        <div><label className="label">ملاحظات إضافية</label><textarea className="input" rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
        {designIds.length > 0 && (
          <label className="flex items-start gap-2 text-xs leading-6"><input type="checkbox" className="mt-1" checked={form.shareOriginalPhotos} onChange={(e) => setForm({ ...form, shareOriginalPhotos: e.target.checked })} /> أوافق على إرسال صوري الأصلية التي رفعتها مع الطلب لفريق المبيعات (التصاميم النهائية تُرسل دائمًا)</label>
        )}
        {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <button disabled={busy} className="btn-bronze w-full !py-3">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} إرسال الطلب لفريق المبيعات</button>
      </form>
    </div>
  );
}
