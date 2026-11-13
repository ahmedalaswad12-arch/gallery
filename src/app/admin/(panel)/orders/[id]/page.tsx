import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireStaff, hasPerm } from "@/lib/auth";
import { loadOrderView } from "@/lib/order-view";
import { ORDER_STATUS, ORDER_STATUS_COLOR, PROJECT_TYPES, REQUEST_TYPES } from "@/lib/labels";
import { getSettings } from "@/lib/settings";
import { OrderUpdateForm } from "./OrderUpdateForm";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaff();
  const { id } = await params;
  const v = await loadOrderView(id);
  if (!v) notFound();
  const { order: o, items, designs } = v;
  const [staff, notes, settings] = await Promise.all([
    prisma.user.findMany({ where: { active: true }, select: { id: true, name: true } }),
    prisma.notification.findMany({ where: { orderId: id }, orderBy: { createdAt: "desc" } }),
    getSettings(),
  ]);
  const total = items.reduce((a, i) => a + (i.unitPrice ?? 0) * i.totalSqm, 0);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">طلب #{o.number}</h1>
          <p className="text-xs text-taupe">{o.createdAt.toLocaleString("ar-SA-u-nu-latn")} · <span className={`rounded-full px-2 py-0.5 ${ORDER_STATUS_COLOR[o.status]}`}>{ORDER_STATUS[o.status]}</span></p>
        </div>
        {hasPerm(s, "export") && (
          <div className="flex gap-2">
            <Link href={`/admin/orders/${o.id}/print`} target="_blank" className="btn-ghost btn-sm">⬇ PDF / طباعة</Link>
            <a href={`/api/admin/orders/export?id=${o.id}`} className="btn-ghost btn-sm">⬇ Excel</a>
          </div>
        )}
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <section className="card space-y-2 p-5 text-sm">
          <h2 className="mb-2 font-semibold">بيانات العميل</h2>
          <p><b>الاسم:</b> {o.customerName}</p>
          <p><b>الجوال:</b> <a dir="ltr" className="underline" href={`tel:${o.phone}`}>{o.phone}</a> · <a className="text-emerald-700 underline" target="_blank" rel="noreferrer" href={`https://wa.me/${o.phone.replace(/\D/g, "").replace(/^0/, "966")}`}>واتساب</a></p>
          <p><b>المدينة:</b> {o.city}</p>
          <p><b>موقع المشروع:</b> {o.projectLocation ?? "—"}</p>
          <p><b>نوع المشروع:</b> {PROJECT_TYPES[o.projectType]}</p>
          <p><b>نوع الطلب:</b> {REQUEST_TYPES[o.requestType]}</p>
          <p><b>ملاحظات:</b> {o.notes ?? "—"}</p>
          <p className="text-xs text-taupe">الصور الأصلية: {o.shareOriginalPhotos ? "وافق العميل على إرسالها" : "لم يوافق العميل"}</p>
        </section>
        <section className="card p-5 lg:col-span-2">
          <OrderUpdateForm orderId={o.id} status={o.status} assigneeId={o.assigneeId ?? ""} staff={staff} />
          <h3 className="mt-5 mb-2 text-sm font-semibold">سجل المتابعة</h3>
          <ul className="max-h-60 space-y-2 overflow-auto text-xs">
            {o.history.map((h) => (
              <li key={h.id} className="rounded-lg bg-sand/60 p-2">
                <span className="text-taupe">{h.createdAt.toLocaleString("ar-SA-u-nu-latn")} · {h.user?.name ?? "النظام"}</span>
                {h.status && <span className={`ms-2 rounded-full px-2 py-0.5 ${ORDER_STATUS_COLOR[h.status]}`}>{ORDER_STATUS[h.status]}</span>}
                {h.text && <p className="mt-1">{h.text}</p>}
              </li>
            ))}
          </ul>
          {notes.length > 0 && <p className="mt-3 text-[11px] text-taupe">الإشعارات: {notes.map((n) => `${n.channel} (${n.status === "sent" ? "أُرسل" : n.status === "logged" ? "محفوظ — SMTP غير مهيأ" : "فشل"})`).join("، ")}</p>}
        </section>
      </div>
      <section className="card overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="bg-sand/60 text-xs text-taupe"><tr>{["", "الصنف", "الشركة", "الكود", "المقاس", "الاستخدام", "المساحة", `الهدر (${o.wastePercent}%)`, "الإجمالي م²", "البلاطات", "الكراتين", "سعر م²", "المصدر", "ملاحظات"].map((h) => <th key={h} className="px-3 py-2.5 text-start">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-stone/60">
            {items.map((i) => (
              <tr key={i.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <td className="px-3 py-2">{i.thumb && <img src={i.thumb} alt="" className="h-10 w-10 rounded-lg object-cover" />}</td>
                <td className="px-3 py-2 font-semibold">{i.productName}</td>
                <td className="px-3 py-2">{i.brandName}</td>
                <td className="px-3 py-2 font-mono text-xs" dir="ltr">{i.sku}</td>
                <td className="px-3 py-2">{i.sizeLabel}</td>
                <td className="px-3 py-2">{i.usage === "floor" ? "أرضية" : "جدار"}</td>
                <td className="px-3 py-2">{i.baseSqm}</td>
                <td className="px-3 py-2">{i.wasteSqm}</td>
                <td className="px-3 py-2 font-bold">{i.totalSqm}</td>
                <td className="px-3 py-2">{i.tiles ?? "—"}</td>
                <td className="px-3 py-2">{i.boxes ?? "—"}</td>
                <td className="px-3 py-2">{i.unitPrice ?? "—"}</td>
                <td className="px-3 py-2 text-xs">{i.source}</td>
                <td className="px-3 py-2 text-xs">{i.notes}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {total > 0 && <p className="p-4 text-sm">الإجمالي التقديري حسب الأسعار المعلنة: <b>{Math.round(total).toLocaleString("en")} {settings.currency}</b></p>}
      </section>
      {designs.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-semibold">التصاميم المرفقة</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {designs.map((d) => (
              <div key={d.id} className="card space-y-2 p-3">
                <div className="grid grid-cols-2 gap-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {d.image && <a href={d.image} target="_blank" rel="noreferrer" className={d.original ? "" : "col-span-2"}><img src={d.image} alt="" className="w-full rounded-xl" /></a>}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {d.original && <a href={d.original} target="_blank" rel="noreferrer"><img src={d.original} alt="الأصل" className="w-full rounded-xl" /></a>}
                </div>
                <p className="text-xs text-taupe">{d.mode === "ai-designer" ? `مصمم الحمامات · ${d.style}` : d.mode === "visualizer-floor" ? "تجربة أرضية" : "تجربة حمام"} · {d.provider}</p>
                <ul className="text-xs">{d.materials.map((m, i) => <li key={i}>• {m.roleLabel ?? m.role}: {m.product?.name} (<span dir="ltr">{m.product?.sku}</span>) {m.areaSqm != null && `≈ ${m.areaSqm} م²`}</li>)}</ul>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
