import Link from "next/link";
import { Plus } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { buildWhere, productInclude, toDTO, filterOptions } from "@/lib/products";
import { PRODUCT_STATUS, USAGES } from "@/lib/labels";
import { StatusBadge } from "@/components/ProductCard";
import { toggleProduct } from "../../actions/products";

export default async function AdminProducts({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireStaff("products");
  const sp = await searchParams;
  const where = buildWhere({ q: sp.q, brand: sp.brand, usage: sp.usage, status: sp.status, category: sp.category }, false);
  const [rows, opts, count] = await Promise.all([
    prisma.product.findMany({ where, include: productInclude, orderBy: { createdAt: "desc" }, take: 200 }),
    filterOptions(),
    prisma.product.count({ where }),
  ]);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold">المنتجات <span className="text-sm text-taupe">({count})</span></h1>
        <div className="flex gap-2">
          <Link href="/admin/import" className="btn-ghost">استيراد من Excel</Link>
          <Link href="/admin/products/new" className="btn-primary"><Plus className="h-4 w-4" /> صنف جديد</Link>
        </div>
      </div>
      <form className="card grid gap-3 p-4 sm:grid-cols-5">
        <input name="q" defaultValue={sp.q} placeholder="بحث بالاسم / رقم الصنف / الكود" className="input sm:col-span-2" />
        <select name="brand" defaultValue={sp.brand ?? ""} className="input">
          <option value="">كل الشركات</option>
          {opts.brands.map((b) => <option key={b.id} value={b.slug}>{b.name}</option>)}
        </select>
        <select name="usage" defaultValue={sp.usage ?? ""} className="input">
          <option value="">كل الاستخدامات</option>
          {Object.entries(USAGES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <div className="flex gap-2">
          <select name="status" defaultValue={sp.status ?? ""} className="input">
            <option value="">كل الحالات</option>
            {Object.entries(PRODUCT_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <button className="btn-primary">تصفية</button>
        </div>
      </form>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="bg-sand/60 text-xs text-taupe">
            <tr>{["", "الصنف", "الشركة", "رقم الصنف", "المقاس", "السعر", "الحالة", "خامة", "منشور", "مميز", "مشاهدات/تجارب"].map((h) => <th key={h} className="px-3 py-2.5 text-start font-semibold">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-stone/60">
            {rows.map((r) => {
              const p = toDTO(r);
              return (
                <tr key={p.id} className="hover:bg-ivory">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <td className="px-3 py-2">{p.thumb && <img src={p.thumb} alt="" className="h-11 w-11 rounded-lg object-cover" />}</td>
                  <td className="px-3 py-2"><Link className="font-semibold hover:underline" href={`/admin/products/${p.id}`}>{p.name}</Link>{p.isDemo && <span className="ms-1 text-[10px] text-amber-700">(تجريبي)</span>}</td>
                  <td className="px-3 py-2">{p.brand.name}</td>
                  <td className="px-3 py-2 font-mono text-xs" dir="ltr">{p.sku}</td>
                  <td className="px-3 py-2">{p.size.label}</td>
                  <td className="px-3 py-2">{r.price != null ? Number(r.price) : "—"}</td>
                  <td className="px-3 py-2"><StatusBadge status={p.status} /></td>
                  <td className="px-3 py-2">{p.hasTexture ? "✓" : <span className="text-red-600">لا</span>}</td>
                  <td className="px-3 py-2"><form action={toggleProduct.bind(null, p.id, "published")}><button className="chip">{r.published ? "نعم" : "لا"}</button></form></td>
                  <td className="px-3 py-2"><form action={toggleProduct.bind(null, p.id, "featured")}><button className="chip">{r.featured ? "★" : "☆"}</button></form></td>
                  <td className="px-3 py-2 text-xs">{r.views} / {r.tries}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
