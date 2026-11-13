import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { UserForm } from "./UserForm";

export default async function UsersPage() {
  await requireStaff("admin");
  const users = await prisma.user.findMany({ orderBy: { createdAt: "asc" }, include: { _count: { select: { assignedOrders: true } } } });
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">الموظفون والصلاحيات</h1>
      <p className="text-sm text-taupe">المدير: صلاحيات كاملة. موظف المبيعات: يرى الطلبات ويتابعها، ويمكن منحه إدارة المنتجات أو التصدير.</p>
      <details className="card p-5"><summary className="cursor-pointer font-semibold">+ إضافة موظف</summary><div className="mt-4"><UserForm /></div></details>
      <div className="space-y-3">
        {users.map((u) => (
          <details key={u.id} className="card p-4">
            <summary className="flex cursor-pointer flex-wrap items-center gap-3 text-sm">
              <b>{u.name}</b><span dir="ltr" className="text-taupe">{u.email}</span>
              <span className="chip">{u.role === "ADMIN" ? "مدير" : "مبيعات"}</span>
              {!u.active && <span className="chip text-red-700">معطّل</span>}
              <span className="text-xs text-taupe">طلبات مسندة: {u._count.assignedOrders} · آخر دخول: {u.lastLoginAt?.toLocaleString("ar-SA-u-nu-latn") ?? "—"}</span>
            </summary>
            <div className="mt-4"><UserForm u={u} /></div>
          </details>
        ))}
      </div>
    </div>
  );
}
