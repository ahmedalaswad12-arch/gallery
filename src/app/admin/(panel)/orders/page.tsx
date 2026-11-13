import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireStaff, hasPerm } from "@/lib/auth";
import { ORDER_STATUS, ORDER_STATUS_COLOR, PROJECT_TYPES, REQUEST_TYPES } from "@/lib/labels";
import type { OrderStatus } from "@prisma/client";

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; mine?: string }> }) {
  const s = await requireStaff();
  const sp = await searchParams;
  const where = {
    ...(sp.status && sp.status in ORDER_STATUS ? { status: sp.status as OrderStatus } : {}),
    ...(sp.mine ? { assigneeId: s.uid } : {}),
    ...(sp.q ? { OR: [{ customerName: { contains: sp.q, mode: "insensitive" as const } }, { phone: { contains: sp.q } }, { city: { contains: sp.q, mode: "insensitive" as const } }, ...(Number(sp.q) ? [{ number: Number(sp.q) }] : [])] } : {}),
  };
  const [orders, counts] = await Promise.all([
    prisma.order.findMany({ where, orderBy: { createdAt: "desc" }, take: 200, include: { items: true, assignee: true } }),
    prisma.order.groupBy({ by: ["status"], _count: true }),
  ]);
  const cnt = Object.fromEntries(counts.map((c) => [c.status, c._count]));
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold">طلبات العملاء</h1>
        {hasPerm(s, "export") && <a href="/api/admin/orders/export" className="btn-ghost btn-sm">⬇ تصدير كل الطلبات Excel</a>}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Link href="/admin/orders" className={`chip ${!sp.status ? "chip-active" : ""}`}>الكل</Link>
        {Object.entries(ORDER_STATUS).map(([k, v]) => <Link key={k} href={`/admin/orders?status=${k}`} className={`chip ${sp.status === k ? "chip-active" : ""}`}>{v} ({cnt[k] ?? 0})</Link>)}
        <Link href="/admin/orders?mine=1" className={`chip ${sp.mine ? "chip-active" : ""}`}>المسندة لي</Link>
      </div>
      <form className="flex gap-2"><input name="q" defaultValue={sp.q} className="input max-w-sm" placeholder="بحث بالاسم أو الجوال أو المدينة أو رقم الطلب" /><button className="btn-primary">بحث</button></form>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="bg-sand/60 text-xs text-taupe"><tr>{["#", "التاريخ", "العميل", "الجوال", "المدينة", "المشروع", "الطلب", "الأصناف", "م²", "المسؤول", "الحالة"].map((h) => <th key={h} className="px-3 py-2.5 text-start">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-stone/60">
            {orders.map((o) => (
              <tr key={o.id} className="hover:bg-ivory">
                <td className="px-3 py-2"><Link href={`/admin/orders/${o.id}`} className="font-bold underline">#{o.number}</Link></td>
                <td className="px-3 py-2 text-xs">{o.createdAt.toLocaleString("ar-SA-u-nu-latn", { dateStyle: "short", timeStyle: "short" })}</td>
                <td className="px-3 py-2">{o.customerName}</td>
                <td className="px-3 py-2" dir="ltr">{o.phone}</td>
                <td className="px-3 py-2">{o.city}</td>
                <td className="px-3 py-2">{PROJECT_TYPES[o.projectType]}</td>
                <td className="px-3 py-2">{REQUEST_TYPES[o.requestType]}</td>
                <td className="px-3 py-2">{o.items.length}</td>
                <td className="px-3 py-2">{Math.round(o.items.reduce((a, i) => a + i.totalSqm, 0))}</td>
                <td className="px-3 py-2 text-xs">{o.assignee?.name ?? "—"}</td>
                <td className="px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-xs ${ORDER_STATUS_COLOR[o.status]}`}>{ORDER_STATUS[o.status]}</span></td>
              </tr>
            ))}
            {orders.length === 0 && <tr><td colSpan={11} className="p-8 text-center text-taupe">لا توجد طلبات</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
