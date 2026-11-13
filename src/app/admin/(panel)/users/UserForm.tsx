"use client";
import { useActionState } from "react";
import { saveUser } from "../../actions/admin";

type U = { id: string; name: string; email: string; role: string; active: boolean; canManageProducts: boolean; canExport: boolean };

export function UserForm({ u }: { u?: U }) {
  const [state, action, pending] = useActionState(saveUser, null);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      {u && <input type="hidden" name="id" value={u.id} />}
      <div><label className="label">الاسم</label><input name="name" defaultValue={u?.name} required className="input" /></div>
      <div><label className="label">البريد الإلكتروني</label><input name="email" type="email" defaultValue={u?.email} required className="input" dir="ltr" /></div>
      <div><label className="label">{u ? "كلمة مرور جديدة (اتركها فارغة للإبقاء)" : "كلمة المرور"}</label><input name="password" type="password" className="input" dir="ltr" autoComplete="new-password" /></div>
      <div><label className="label">الدور</label><select name="role" defaultValue={u?.role ?? "SALES"} className="input"><option value="SALES">موظف مبيعات</option><option value="ADMIN">مدير</option></select></div>
      <div className="flex flex-wrap gap-4 text-sm sm:col-span-2">
        <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={u?.active ?? true} /> الحساب مفعّل</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="canManageProducts" defaultChecked={u?.canManageProducts ?? false} /> إدارة المنتجات والشركات</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="canExport" defaultChecked={u?.canExport ?? true} /> تصدير PDF/Excel</label>
      </div>
      <div className="flex items-center gap-3">
        <button className="btn-primary btn-sm" disabled={pending}>حفظ</button>
        {state?.error && <span className="text-xs text-red-700">{state.error}</span>}
        {state?.ok && <span className="text-xs text-emerald-700">{state.ok}</span>}
      </div>
    </form>
  );
}
