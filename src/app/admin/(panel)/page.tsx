import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { ORDER_STATUS, ORDER_STATUS_COLOR } from "@/lib/labels";

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  await requireStaff();
  const { denied } = await searchParams;
  const since = new Date(Date.now() - 30 * 86400_000);
  const [products, brands, newOrders, orders30, tries30, designs30, recent] = await Promise.all([
    prisma.product.count({ where: { published: true } }),
    prisma.brand.count({ where: { contracted: true } }),
    prisma.order.count({ where: { status: "NEW" } }),
    prisma.order.count({ where: { createdAt: { gte: since } } }),
    prisma.event.count({ where: { type: "try", createdAt: { gte: since } } }),
    prisma.design.count({ where: { createdAt: { gte: since } } }),
    prisma.order.findMany({ orderBy: { createdAt: "desc" }, take: 8, include: { _count: { select: { items: true } } } }),
  ]);
  const stats = [
    ["طلبات جديدة", newOrders, "/admin/orders?status=NEW"],
    ["طلبات آخر 30 يومًا", orders30, "/admin/orders"],
    ["تجارب المحاكاة (30 يومًا)", tries30, "/admin/reports"],
    ["تصاميم العملاء (30 يومًا)", designs30, "/admin/designs"],
    ["أصناف منشورة", products, "/admin/products"],
    ["شركات متعاقد معها", brands, "/admin/brands"],
  ] as const;
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">نظرة عامة</h1>
      {denied && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">ليست لديك صلاحية للوصول إلى تلك الصفحة.</p>}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        {stats.map(([l, v, href]) => (
          <Link key={l} href={href} className="card p-4 hover:border-bronze">
            <p className="text-xs text-taupe">{l}</p>
            <p className="mt-1 text-2xl font-bold">{v}</p>
          </Link>
        ))}
      </div>
      <section className="card p-5">
        <div className="mb-3 flex justify-between"><h2 className="font-semibold">أحدث الطلبات</h2><Link href="/admin/orders" className="text-xs underline">الكل</Link></div>
        {recent.length === 0 ? <p className="text-sm text-taupe">لا توجد طلبات بعد.</p> : (
          <ul className="divide-y divide-stone/60 text-sm">
            {recent.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <Link href={`/admin/orders/${o.id}`} className="font-semibold hover:underline">#{o.number} — {o.customerName}</Link>
                <span className="text-xs text-taupe">{o.city} · {o._count.items} صنف · {o.createdAt.toLocaleString("ar-SA-u-nu-latn")}</span>
                <span className={`rounded-full px-2 py-0.5 text-xs ${ORDER_STATUS_COLOR[o.status]}`}>{ORDER_STATUS[o.status]}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
