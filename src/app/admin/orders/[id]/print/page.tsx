import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { loadOrderView } from "@/lib/order-view";
import { ORDER_STATUS, PROJECT_TYPES, REQUEST_TYPES } from "@/lib/labels";
import { getSettings } from "@/lib/settings";
import { Logo } from "@/components/Logo";
import { PrintButton } from "./PrintButton";

export const metadata = { title: "طباعة الطلب" };

/** نسخة قابلة للطباعة والحفظ PDF (تدعم العربية بالكامل عبر محرك المتصفح) */
export default async function PrintOrder({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("export");
  const { id } = await params;
  const v = await loadOrderView(id);
  if (!v) notFound();
  const { order: o, items, designs } = v;
  const s = await getSettings();
  return (
    <div className="mx-auto max-w-4xl space-y-6 bg-white p-8 text-sm print:p-0">
      <PrintButton />
      <header className="flex items-start justify-between border-b border-stone pb-4">
        <Logo />
        <div className="text-end text-xs leading-6">
          <p className="text-lg font-bold">طلب #{o.number}</p>
          <p>{o.createdAt.toLocaleString("ar-SA-u-nu-latn")}</p>
          <p>الحالة: {ORDER_STATUS[o.status]}</p>
        </div>
      </header>
      <section className="grid grid-cols-2 gap-2 text-xs leading-6">
        <p><b>العميل:</b> {o.customerName}</p><p><b>الجوال:</b> <span dir="ltr">{o.phone}</span></p>
        <p><b>المدينة:</b> {o.city}</p><p><b>موقع المشروع:</b> {o.projectLocation ?? "—"}</p>
        <p><b>نوع المشروع:</b> {PROJECT_TYPES[o.projectType]}</p><p><b>نوع الطلب:</b> {REQUEST_TYPES[o.requestType]}</p>
      </section>
      <table className="w-full border-collapse text-[11px]">
        <thead><tr className="bg-sand">{["الصنف", "الشركة", "الكود", "المقاس", "الاستخدام", "المساحة م²", `هدر ${o.wastePercent}%`, "الإجمالي م²", "البلاطات", "الكراتين", "ملاحظات"].map((h) => <th key={h} className="border border-stone p-1.5 text-start">{h}</th>)}</tr></thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.id}>
              <td className="border border-stone p-1.5">{i.productName}</td><td className="border border-stone p-1.5">{i.brandName}</td>
              <td className="border border-stone p-1.5" dir="ltr">{i.sku}</td><td className="border border-stone p-1.5">{i.sizeLabel}</td>
              <td className="border border-stone p-1.5">{i.usage === "floor" ? "أرضية" : "جدار"}</td><td className="border border-stone p-1.5">{i.baseSqm}</td>
              <td className="border border-stone p-1.5">{i.wasteSqm}</td><td className="border border-stone p-1.5 font-bold">{i.totalSqm}</td>
              <td className="border border-stone p-1.5">{i.tiles ?? "—"}</td><td className="border border-stone p-1.5">{i.boxes ?? "—"}</td><td className="border border-stone p-1.5">{i.notes}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {o.notes && <p className="text-xs"><b>ملاحظات العميل:</b> {o.notes}</p>}
      {designs.length > 0 && (
        <section className="grid grid-cols-2 gap-3" style={{ breakInside: "avoid" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {designs.map((d) => d.image && <img key={d.id} src={d.image} alt="" className="w-full rounded-lg" />)}
        </section>
      )}
      <footer className="border-t border-stone pt-3 text-[10px] text-taupe">{s.showroomName} · {s.showroomAddress} {s.showroomPhone && `· ${s.showroomPhone}`}</footer>
    </div>
  );
}
