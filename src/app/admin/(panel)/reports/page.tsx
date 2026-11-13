import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  await requireStaff();
  const days = Math.min(365, Math.max(1, Number((await searchParams).days) || 30));
  const since = new Date(Date.now() - days * 86400_000);
  const [byType, ordered, sold, sessionsWithOrders, cartEvents, products] = await Promise.all([
    prisma.event.groupBy({ by: ["type", "productId"], where: { createdAt: { gte: since }, productId: { not: null } }, _count: true }),
    prisma.orderItem.groupBy({ by: ["productId"], where: { order: { createdAt: { gte: since } } }, _sum: { totalSqm: true }, _count: true }),
    prisma.orderItem.groupBy({ by: ["productId"], where: { order: { createdAt: { gte: since }, status: "SOLD" } }, _sum: { totalSqm: true } }),
    prisma.order.findMany({ where: { createdAt: { gte: since }, sessionId: { not: null } }, select: { sessionId: true } }),
    prisma.event.findMany({ where: { type: "cart_add", createdAt: { gte: since } }, select: { productId: true, sessionId: true } }),
    prisma.product.findMany({ select: { id: true, name: true, sku: true, brand: { select: { name: true } } } }),
  ]);
  const pm = new Map(products.map((p) => [p.id, p]));
  const metric = (t: string) => {
    const m = new Map<string, number>();
    for (const r of byType) if (r.type === t && r.productId) m.set(r.productId, r._count);
    return m;
  };
  const views = metric("view"), tries = metric("try"), carts = metric("cart_add");
  // أصناف أُضيفت للقائمة من زوار لم يرسلوا أي طلب
  const ordering = new Set(sessionsWithOrders.map((s) => s.sessionId));
  const abandoned = new Map<string, Set<string>>();
  for (const e of cartEvents) {
    if (!e.productId || !e.sessionId || ordering.has(e.sessionId)) continue;
    if (!abandoned.has(e.productId)) abandoned.set(e.productId, new Set());
    abandoned.get(e.productId)!.add(e.sessionId);
  }
  const soldMap = new Map(sold.map((s) => [s.productId, s._sum.totalSqm ?? 0]));
  const ids = [...new Set([...views.keys(), ...tries.keys(), ...carts.keys(), ...ordered.map((o) => o.productId!).filter(Boolean)])];
  const rows = ids
    .map((id) => {
      const o = ordered.find((x) => x.productId === id);
      return { id, p: pm.get(id), views: views.get(id) ?? 0, tries: tries.get(id) ?? 0, carts: carts.get(id) ?? 0, abandoned: abandoned.get(id)?.size ?? 0, orders: o?._count ?? 0, sqm: Math.round(o?._sum.totalSqm ?? 0), sold: Math.round(soldMap.get(id) ?? 0) };
    })
    .filter((r) => r.p)
    .sort((a, b) => b.orders - a.orders || b.tries - a.tries || b.views - a.views);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold">تقارير الأصناف</h1>
        <div className="flex gap-1.5">{[7, 30, 90, 365].map((d) => <Link key={d} href={`/admin/reports?days=${d}`} className={`chip ${d === days ? "chip-active" : ""}`}>{d} يوم</Link>)}</div>
      </div>
      <p className="text-xs text-taupe">«متروك» = عدد الزوار الذين أضافوا الصنف لقائمة الطلب ولم يرسلوا أي طلب خلال الفترة.</p>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[800px] text-sm">
          <thead className="bg-sand/60 text-xs text-taupe"><tr>{["الصنف", "الشركة", "الكود", "مشاهدات", "مرات التجربة", "إضافة للقائمة", "متروك دون طلب", "طلبات", "م² مطلوبة", "م² مباعة"].map((h) => <th key={h} className="px-3 py-2.5 text-start">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-stone/60">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="px-3 py-2"><Link href={`/admin/products/${r.id}`} className="hover:underline">{r.p!.name}</Link></td>
                <td className="px-3 py-2 text-xs">{r.p!.brand.name}</td>
                <td className="px-3 py-2 font-mono text-xs" dir="ltr">{r.p!.sku}</td>
                <td className="px-3 py-2">{r.views}</td><td className="px-3 py-2">{r.tries}</td><td className="px-3 py-2">{r.carts}</td>
                <td className="px-3 py-2">{r.abandoned > 0 ? <b className="text-amber-700">{r.abandoned}</b> : 0}</td>
                <td className="px-3 py-2 font-bold">{r.orders}</td><td className="px-3 py-2">{r.sqm}</td><td className="px-3 py-2 text-emerald-700">{r.sold}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={10} className="p-8 text-center text-taupe">لا توجد بيانات في هذه الفترة</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
