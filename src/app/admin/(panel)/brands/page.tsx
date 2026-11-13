import { requireStaff } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { fileUrl } from "@/lib/storage";
import { BrandForm } from "./BrandForm";
import { deleteBrand, purgeDemo } from "../../actions/catalog";

export default async function BrandsPage() {
  const s = await requireStaff("products");
  const brands = await prisma.brand.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { _count: { select: { products: true } } } });
  const hasDemo = brands.some((b) => b.isDemo);
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">الشركات المصنعة والعلامات التجارية</h1>
      <p className="text-sm text-taupe">تظهر في شريط الصفحة الرئيسية فقط الشركات المحدد عليها «متعاقد معها».</p>
      {hasDemo && s.role === "ADMIN" && (
        <form action={purgeDemo} className="card flex flex-wrap items-center justify-between gap-3 border-amber-200 bg-amber-50 p-4 text-sm">
          <span>توجد شركات وأصناف تجريبية. احذفها بعد إدخال الشركات المتعاقد معها فعليًا.</span>
          <button className="btn-sm btn border border-amber-400 bg-white">حذف كل البيانات التجريبية</button>
        </form>
      )}
      <details className="card p-5" open={brands.length === 0}>
        <summary className="cursor-pointer font-semibold">+ إضافة شركة جديدة</summary>
        <div className="mt-4"><BrandForm /></div>
      </details>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {brands.map((b) => (
          <div key={b.id} className="card space-y-3 p-4">
            <div className="flex items-center gap-3">
              <div className="grid h-16 w-28 place-items-center rounded-xl bg-sand p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {b.logoPath ? <img src={fileUrl(b.logoPath)} alt="" className="max-h-full max-w-full object-contain" /> : <span className="text-xs text-taupe">بدون شعار</span>}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{b.name} {b.isDemo && <span className="text-[10px] text-amber-700">(تجريبي)</span>}</p>
                <p className="text-xs text-taupe">{b._count.products} صنف · {b.contracted ? "متعاقد معها ✓" : "غير ظاهرة"}</p>
                {b.website && <a href={b.website} target="_blank" rel="noreferrer" className="text-xs text-bronze underline" dir="ltr">{b.website}</a>}
              </div>
            </div>
            <details>
              <summary className="cursor-pointer text-xs text-graphite">تعديل</summary>
              <div className="mt-3"><BrandForm b={b} /></div>
            </details>
            <form action={deleteBrand.bind(null, b.id)}>
              <button className="text-xs text-red-700 underline">{b._count.products > 0 ? "إيقاف الظهور (لها أصناف)" : "حذف الشركة"}</button>
            </form>
          </div>
        ))}
      </div>
    </div>
  );
}
