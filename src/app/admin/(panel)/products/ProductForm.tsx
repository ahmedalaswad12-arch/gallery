"use client";
import { useActionState } from "react";
import { saveProduct } from "../../actions/products";
import { USAGES, STYLES, PRODUCT_STATUS } from "@/lib/labels";

type Opt = { id: string; name?: string; label?: string };
export type ProductFormValues = {
  id?: string; name?: string; nameEn?: string | null; sku?: string; refCode?: string | null; description?: string | null;
  brandId?: string; sizeId?: string; finishId?: string | null; colorId?: string | null; categoryIds?: string[];
  usages?: string[]; styleTags?: string[]; thicknessMm?: number | null; price?: number | null; showPrice?: boolean;
  status?: string; stockSqm?: number | null; tilesPerBox?: number | null; sqmPerBox?: number | null; featured?: boolean; published?: boolean;
};

export function ProductForm({ v = {}, opts }: { v?: ProductFormValues; opts: { brands: Opt[]; sizes: Opt[]; finishes: Opt[]; colors: Opt[]; categories: Opt[] } }) {
  const [state, action, pending] = useActionState(saveProduct, null);
  const isNew = !v.id;
  return (
    <form action={action} className="space-y-6">
      {v.id && <input type="hidden" name="id" value={v.id} />}
      <section className="card grid gap-4 p-5 sm:grid-cols-2">
        <h2 className="font-semibold sm:col-span-2">البيانات الأساسية</h2>
        <F label="اسم الصنف *"><input name="name" required defaultValue={v.name} className="input" /></F>
        <F label="الاسم بالإنجليزية"><input name="nameEn" defaultValue={v.nameEn ?? ""} className="input" dir="ltr" /></F>
        <F label="الشركة المصنعة / العلامة التجارية *">
          <select name="brandId" required defaultValue={v.brandId ?? ""} className="input">
            <option value="" disabled>اختر الشركة</option>
            {opts.brands.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </F>
        <F label="رقم الصنف لدى المورد *"><input name="sku" required defaultValue={v.sku} className="input" dir="ltr" /></F>
        <F label="الكود المرجعي (داخلي)"><input name="refCode" defaultValue={v.refCode ?? ""} className="input" dir="ltr" /></F>
        <F label="المقاس (سم) *">
          <select name="sizeId" required defaultValue={v.sizeId ?? ""} className="input">
            <option value="" disabled>اختر المقاس</option>
            {opts.sizes.map((o) => <option key={o.id} value={o.id}>{"\u2066" + o.label + "\u2069"}</option>)}
          </select>
        </F>
        <F label="التشطيب">
          <select name="finishId" defaultValue={v.finishId ?? ""} className="input">
            <option value="">—</option>
            {opts.finishes.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </F>
        <F label="اللون">
          <select name="colorId" defaultValue={v.colorId ?? ""} className="input">
            <option value="">—</option>
            {opts.colors.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </F>
        <F label="الوصف" wide><textarea name="description" defaultValue={v.description ?? ""} rows={3} className="input" /></F>
      </section>

      <section className="card grid gap-4 p-5 sm:grid-cols-3">
        <h2 className="font-semibold sm:col-span-3">النوع والتصنيف</h2>
        <Checks title="نوع الصنف / الاستخدام" name="usages" items={Object.entries(USAGES)} selected={v.usages ?? []} />
        <Checks title="التصنيف (المظهر)" name="categoryIds" items={opts.categories.map((c) => [c.id, c.name!])} selected={v.categoryIds ?? []} />
        <Checks title="الأنماط المناسبة (لمصمم الحمامات)" name="styleTags" items={Object.entries(STYLES)} selected={v.styleTags ?? []} />
      </section>

      <section className="card grid gap-4 p-5 sm:grid-cols-4">
        <h2 className="font-semibold sm:col-span-4">السعر والمخزون والتعبئة</h2>
        <F label="سعر المتر المربع (اختياري)"><input name="price" inputMode="decimal" defaultValue={v.price ?? ""} className="input" /></F>
        <F label="الحالة">
          <select name="status" defaultValue={v.status ?? "AVAILABLE"} className="input">
            {Object.entries(PRODUCT_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </F>
        <F label="الكمية المتاحة (م²)"><input name="stockSqm" inputMode="decimal" defaultValue={v.stockSqm ?? ""} className="input" /></F>
        <F label="السماكة (مم)"><input name="thicknessMm" inputMode="decimal" defaultValue={v.thicknessMm ?? ""} className="input" /></F>
        <F label="عدد البلاطات في الكرتون"><input name="tilesPerBox" inputMode="numeric" defaultValue={v.tilesPerBox ?? ""} className="input" /></F>
        <F label="م² في الكرتون (يُحسب تلقائيًا إن تُرك فارغًا)"><input name="sqmPerBox" inputMode="decimal" defaultValue={v.sqmPerBox ?? ""} className="input" /></F>
        <div className="flex flex-wrap items-end gap-4 text-sm sm:col-span-2">
          <label className="flex items-center gap-2"><input type="checkbox" name="showPrice" defaultChecked={v.showPrice ?? true} /> إظهار السعر للعملاء</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="published" defaultChecked={v.published ?? true} /> منشور</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="featured" defaultChecked={v.featured ?? false} /> صنف مميز</label>
        </div>
      </section>

      {isNew && (
        <section className="card grid gap-4 p-5 sm:grid-cols-3">
          <h2 className="font-semibold sm:col-span-3">الصور <span className="text-xs font-normal text-taupe">(يمكنك إضافة المزيد بعد الحفظ)</span></h2>
          <F label="صور الكتالوج (متعددة)"><input type="file" name="catalogImages" multiple accept="image/*" className="input" /></F>
          <F label="صور عرض إضافية"><input type="file" name="galleryImages" multiple accept="image/*" className="input" /></F>
          <F label="صورة الخامة للمحاكاة (وجه بلاطة واحدة، عالية الدقة)"><input type="file" name="textureImages" accept="image/*" className="input" /></F>
        </section>
      )}

      {state?.error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
      {state?.ok && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{state.ok}</p>}
      <button className="btn-primary" disabled={pending}>{pending ? "جارٍ الحفظ…" : isNew ? "إنشاء الصنف" : "حفظ التعديلات"}</button>
    </form>
  );
}

function F({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return <div className={wide ? "sm:col-span-full" : ""}><label className="label">{label}</label>{children}</div>;
}

function Checks({ title, name, items, selected }: { title: string; name: string; items: [string, string][]; selected: string[] }) {
  return (
    <div>
      <p className="label">{title}</p>
      <div className="flex flex-wrap gap-2">
        {items.map(([k, l]) => (
          <label key={k} className="chip cursor-pointer has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-ivory">
            <input type="checkbox" name={name} value={k} defaultChecked={selected.includes(k)} className="hidden" /> {l}
          </label>
        ))}
      </div>
    </div>
  );
}
