import Link from "next/link";
import { Search, SlidersHorizontal } from "lucide-react";
import { listProducts, filterOptions, type ProductFilters } from "@/lib/products";
import { ProductCard } from "@/components/ProductCard";
import { USAGES, PRODUCT_STATUS, ltr } from "@/lib/labels";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "المنتجات" };
export const dynamic = "force-dynamic";

const PAGE = 24;

export default async function ProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const f: ProductFilters = { q: sp.q, brand: sp.brand, category: sp.category, usage: sp.usage, size: sp.size, finish: sp.finish, color: sp.color, status: sp.status, sort: sp.sort };
  const page = Math.max(1, Number(sp.page) || 1);
  const [{ items, total }, opts, settings] = await Promise.all([listProducts(f, PAGE, (page - 1) * PAGE), filterOptions(), getSettings()]);
  const brand = opts.brands.find((b) => b.slug === f.brand);
  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...f, ...patch })) if (v) p.set(k, v);
    return `/products?${p.toString()}`;
  };
  const Chip = ({ k, v, label }: { k: keyof ProductFilters; v: string; label: string }) => (
    <Link href={qs({ [k]: f[k] === v ? undefined : v, page: undefined } as never)} className={`chip ${f[k] === v ? "chip-active" : ""}`}>{label}</Link>
  );

  return (
    <div className="container-x py-10">
      <div className="mb-8 space-y-2">
        <p className="eyebrow">الكتالوج</p>
        <h1 className="section-title">{brand ? `منتجات ${brand.name}` : "جميع المنتجات"}</h1>
        <p className="text-sm text-taupe">{total} صنف</p>
      </div>

      <form className="card mb-6 flex flex-col gap-3 p-4 md:flex-row md:items-end" action="/products">
        {Object.entries(f).map(([k, v]) => (k !== "q" && v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
        <div className="flex-1">
          <label className="label">بحث بالاسم أو رقم الصنف أو الكود أو الشركة</label>
          <div className="relative">
            <Search className="absolute top-3 start-3 h-4 w-4 text-taupe" />
            <input name="q" defaultValue={f.q} className="input ps-9" placeholder="مثال: رخام، DA-1001، 60×120" />
          </div>
        </div>
        <div>
          <label className="label">الترتيب</label>
          <select name="sort" defaultValue={f.sort ?? ""} className="input">
            <option value="">الأحدث</option>
            <option value="popular">الأكثر مشاهدة</option>
            <option value="tried">الأكثر تجربة</option>
            <option value="price_asc">السعر: الأقل</option>
            <option value="price_desc">السعر: الأعلى</option>
          </select>
        </div>
        <button className="btn-primary">بحث</button>
      </form>

      <div className="grid gap-8 lg:grid-cols-[250px_1fr]">
        <aside className="space-y-5 text-sm">
          <div className="flex items-center gap-2 font-semibold"><SlidersHorizontal className="h-4 w-4" /> الفلترة</div>
          <Group title="الشركة">{opts.brands.map((b) => <Chip key={b.id} k="brand" v={b.slug} label={b.name} />)}</Group>
          <Group title="الاستخدام">{Object.entries(USAGES).map(([v, l]) => <Chip key={v} k="usage" v={v} label={l} />)}</Group>
          <Group title="التصنيف">{opts.categories.map((c) => <Chip key={c.id} k="category" v={c.slug} label={c.name} />)}</Group>
          <Group title="المقاس (سم)">{opts.sizes.map((s) => <Chip key={s.id} k="size" v={s.label} label={ltr(s.label)} />)}</Group>
          <Group title="التشطيب">{opts.finishes.map((s) => <Chip key={s.id} k="finish" v={s.name} label={s.name} />)}</Group>
          <Group title="اللون">
            {opts.colors.map((c) => (
              <Link key={c.id} href={qs({ color: f.color === c.name ? undefined : c.name, page: undefined })} className={`chip ${f.color === c.name ? "chip-active" : ""}`}>
                <span className="h-3 w-3 rounded-full border border-black/10" style={{ background: c.hex }} /> {c.name}
              </Link>
            ))}
          </Group>
          <Group title="الحالة">{Object.entries(PRODUCT_STATUS).map(([v, l]) => <Chip key={v} k="status" v={v} label={l} />)}</Group>
          <Link href="/products" className="text-xs text-taupe underline">مسح كل الفلاتر</Link>
        </aside>
        <div>
          {items.length === 0 ? (
            <div className="card p-12 text-center text-taupe">لا توجد أصناف مطابقة.</div>
          ) : (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
              {items.map((p) => <ProductCard key={p.id} p={p} currency={settings.currency} />)}
            </div>
          )}
          {total > PAGE && (
            <div className="mt-8 flex justify-center gap-2">
              {Array.from({ length: Math.ceil(total / PAGE) }, (_, i) => i + 1).map((n) => (
                <Link key={n} href={qs({ page: String(n) })} className={`chip ${n === page ? "chip-active" : ""}`}>{n}</Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2 text-xs font-semibold text-taupe">{title}</p>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}
