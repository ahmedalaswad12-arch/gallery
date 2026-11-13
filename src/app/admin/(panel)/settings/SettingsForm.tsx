"use client";
import { useActionState } from "react";
import { saveSiteSettings } from "../../actions/admin";
import type { SiteSettings } from "@/lib/settings";

export function SettingsForm({ s }: { s: SiteSettings }) {
  const [state, action, pending] = useActionState(saveSiteSettings, null);
  const F = ({ name, label, value, ltr, type = "text" }: { name: string; label: string; value: string | number; ltr?: boolean; type?: string }) => (
    <div><label className="label">{label}</label><input name={name} type={type} defaultValue={value} className="input" dir={ltr ? "ltr" : undefined} /></div>
  );
  return (
    <form action={action} className="space-y-5">
      <section className="card grid gap-4 p-5 sm:grid-cols-3">
        <h2 className="font-semibold sm:col-span-3">الحسابات والحدود</h2>
        <F name="wastePercent" label="نسبة الهدر والقص الافتراضية (%)" value={s.wastePercent} type="number" />
        <F name="currency" label="العملة" value={s.currency} />
        <F name="maxUploadMb" label="أقصى حجم لصورة العميل (MB)" value={s.maxUploadMb} type="number" />
        <F name="aiDailyLimitSegment" label="حد التعرف الآلي اليومي لكل زائر" value={s.aiDailyLimitSegment} type="number" />
        <F name="aiDailyLimitGenerate" label="حد تصاميم الذكاء الاصطناعي اليومي لكل زائر" value={s.aiDailyLimitGenerate} type="number" />
        <F name="uploadRetentionDays" label="مدة الاحتفاظ بصور العملاء (يوم)" value={s.uploadRetentionDays} type="number" />
      </section>
      <section className="card grid gap-4 p-5 sm:grid-cols-2">
        <h2 className="font-semibold sm:col-span-2">إشعارات المبيعات</h2>
        <div className="sm:col-span-2"><label className="label">بريد فريق المبيعات (افصل بفاصلة)</label><input name="salesEmails" defaultValue={s.salesEmails.join(", ")} className="input" dir="ltr" placeholder="sales@example.com, manager@example.com" /></div>
      </section>
      <section className="card grid gap-4 p-5 sm:grid-cols-2">
        <h2 className="font-semibold sm:col-span-2">معلومات المعرض (تظهر في الموقع)</h2>
        <F name="showroomName" label="اسم المعرض" value={s.showroomName} />
        <F name="showroomAddress" label="العنوان" value={s.showroomAddress} />
        <F name="showroomPhone" label="الهاتف" value={s.showroomPhone} ltr />
        <F name="showroomWhatsapp" label="واتساب" value={s.showroomWhatsapp} ltr />
        <F name="showroomEmail" label="البريد" value={s.showroomEmail} ltr />
        <F name="showroomHours" label="ساعات العمل" value={s.showroomHours} />
        <div className="sm:col-span-2"><F name="showroomMapUrl" label="رابط الموقع على الخريطة" value={s.showroomMapUrl} ltr /></div>
      </section>
      <div className="flex items-center gap-3">
        <button className="btn-primary" disabled={pending}>حفظ الإعدادات</button>
        {state?.error && <span className="text-sm text-red-700">{state.error}</span>}
        {state?.ok && <span className="text-sm text-emerald-700">{state.ok}</span>}
      </div>
    </form>
  );
}
