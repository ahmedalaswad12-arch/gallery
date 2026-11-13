"use client";
import { useActionState } from "react";
import { saveBrand } from "../../actions/catalog";

type B = { id: string; name: string; nameEn: string | null; website: string | null; country: string | null; description: string | null; contracted: boolean; sortOrder: number };

export function BrandForm({ b }: { b?: B }) {
  const [state, action, pending] = useActionState(saveBrand, null);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      {b && <input type="hidden" name="id" value={b.id} />}
      <div><label className="label">اسم الشركة *</label><input name="name" required defaultValue={b?.name} className="input" /></div>
      <div><label className="label">الاسم بالإنجليزية</label><input name="nameEn" defaultValue={b?.nameEn ?? ""} className="input" dir="ltr" /></div>
      <div><label className="label">رابط الموقع</label><input name="website" defaultValue={b?.website ?? ""} className="input" dir="ltr" placeholder="https://" /></div>
      <div><label className="label">بلد المنشأ</label><input name="country" defaultValue={b?.country ?? ""} className="input" /></div>
      <div><label className="label">الشعار (PNG/SVG/JPG)</label><input name="logo" type="file" accept="image/*" className="input" /></div>
      <div><label className="label">ترتيب الظهور</label><input name="sortOrder" type="number" defaultValue={b?.sortOrder ?? 0} className="input" /></div>
      <div className="sm:col-span-2"><label className="label">نبذة</label><textarea name="description" defaultValue={b?.description ?? ""} rows={2} className="input" /></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="contracted" defaultChecked={b?.contracted ?? true} /> متعاقد معها (تظهر في الموقع)</label>
      <div className="flex items-center gap-3 sm:justify-end">
        {state?.error && <span className="text-xs text-red-700">{state.error}</span>}
        {state?.ok && <span className="text-xs text-emerald-700">{state.ok}</span>}
        <button className="btn-primary btn-sm" disabled={pending}>{pending ? "…" : "حفظ"}</button>
      </div>
    </form>
  );
}
