import Link from "next/link";
import { requireStaff, hasPerm } from "@/lib/auth";
import { Logo } from "@/components/Logo";
import { logout } from "../actions/auth";
import { AdminNav } from "./AdminNav";

export const metadata = { title: "لوحة الإدارة", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const s = await requireStaff();
  const items = [
    { href: "/admin", label: "نظرة عامة", show: true },
    { href: "/admin/orders", label: "طلبات العملاء", show: true },
    { href: "/admin/products", label: "المنتجات", show: hasPerm(s, "products") },
    { href: "/admin/import", label: "استيراد Excel والصور", show: hasPerm(s, "products") },
    { href: "/admin/brands", label: "الشركات المصنعة", show: hasPerm(s, "products") },
    { href: "/admin/attributes", label: "التصنيفات والمقاسات والألوان", show: hasPerm(s, "products") },
    { href: "/admin/designs", label: "صور وتصاميم العملاء", show: true },
    { href: "/admin/reports", label: "التقارير", show: true },
    { href: "/admin/users", label: "الموظفون والصلاحيات", show: s.role === "ADMIN" },
    { href: "/admin/settings", label: "الإعدادات", show: s.role === "ADMIN" },
  ].filter((i) => i.show);
  return (
    <div className="min-h-screen bg-[#f3f1ec] lg:grid lg:grid-cols-[240px_1fr]">
      <aside className="no-print border-b border-stone bg-white lg:sticky lg:top-0 lg:h-screen lg:border-b-0 lg:border-e">
        <div className="flex items-center justify-between p-4 lg:block lg:space-y-6 lg:p-5">
          <Link href="/admin"><Logo /></Link>
          <div className="text-xs text-taupe lg:block">
            {s.name} · {s.role === "ADMIN" ? "مدير" : "مبيعات"}
          </div>
        </div>
        <AdminNav items={items.map(({ href, label }) => ({ href, label }))} />
        <div className="hidden gap-2 p-4 lg:flex">
          <Link href="/" className="btn-ghost btn-sm" target="_blank">عرض الموقع</Link>
          <form action={logout}><button className="btn-ghost btn-sm">خروج</button></form>
        </div>
      </aside>
      <div className="min-w-0 p-4 sm:p-6 lg:p-8">{children}</div>
    </div>
  );
}
