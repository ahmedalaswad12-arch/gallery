import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { fileUrl } from "@/lib/storage";

const MODE: Record<string, string> = { "visualizer-floor": "تجربة أرضية", "visualizer-bathroom": "تجربة حمام", "ai-designer": "مصمم الحمامات" };

export default async function DesignsPage() {
  await requireStaff();
  const since = new Date(Date.now() - 30 * 86400_000);
  const [orders, stats, uploads] = await Promise.all([
    prisma.order.findMany({ where: { designIds: { isEmpty: false } }, orderBy: { createdAt: "desc" }, take: 60, select: { id: true, number: true, customerName: true, designIds: true, shareOriginalPhotos: true } }),
    prisma.design.groupBy({ by: ["mode"], where: { createdAt: { gte: since } }, _count: true }),
    prisma.upload.count({ where: { createdAt: { gte: since } } }),
  ]);
  const designs = await prisma.design.findMany({ where: { id: { in: orders.flatMap((o) => o.designIds) } }, include: { upload: true } });
  const dm = new Map(designs.map((d) => [d.id, d]));
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">صور وتصاميم العملاء</h1>
      <p className="text-sm text-taupe">حفاظًا على الخصوصية تظهر هنا فقط التصاميم التي أرفقها العملاء بطلباتهم، والصور الأصلية فقط لمن وافق على إرسالها.</p>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <div className="card p-4"><p className="text-xs text-taupe">صور مرفوعة (30 يومًا)</p><p className="text-2xl font-bold">{uploads}</p></div>
        {stats.map((s) => <div key={s.mode} className="card p-4"><p className="text-xs text-taupe">{MODE[s.mode] ?? s.mode} (30 يومًا)</p><p className="text-2xl font-bold">{s._count}</p></div>)}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {orders.flatMap((o) =>
          o.designIds.map((id) => {
            const d = dm.get(id);
            if (!d?.resultPath) return null;
            return (
              <div key={id} className="card overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={fileUrl(d.resultPath)} alt="" className="aspect-[4/3] w-full object-cover" />
                <div className="flex items-center justify-between p-3 text-xs">
                  <Link href={`/admin/orders/${o.id}`} className="font-semibold underline">طلب #{o.number} — {o.customerName}</Link>
                  <span className="text-taupe">{MODE[d.mode]}</span>
                </div>
                {o.shareOriginalPhotos && d.upload && <a href={fileUrl(d.upload.path)} target="_blank" rel="noreferrer" className="block px-3 pb-3 text-xs text-bronze underline">الصورة الأصلية</a>}
              </div>
            );
          }),
        )}
      </div>
    </div>
  );
}
