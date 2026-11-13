import Link from "next/link";
import type { ProductDTO } from "@/lib/products";
import { PRODUCT_STATUS } from "@/lib/labels";

export function StatusBadge({ status }: { status: string }) {
  const cls = status === "AVAILABLE" ? "bg-emerald-50 text-emerald-700" : status === "ON_ORDER" ? "bg-amber-50 text-amber-700" : "bg-stone-100 text-stone-500";
  return <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${cls}`}>{PRODUCT_STATUS[status]}</span>;
}

export function ProductCard({ p, currency = "ر.س" }: { p: ProductDTO; currency?: string }) {
  return (
    <Link href={`/products/${p.id}`} className="group card overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg">
      <div className="relative aspect-square overflow-hidden bg-sand">
        {p.thumb && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.thumb} alt={p.name} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
        )}
        <span className="absolute top-2 start-2 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold">{p.size.label}</span>
        {p.isDemo && <span className="absolute top-2 end-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] text-amber-800">تجريبي</span>}
      </div>
      <div className="space-y-1.5 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[11px] text-taupe">{p.brand.name}</span>
          <StatusBadge status={p.status} />
        </div>
        <h3 className="line-clamp-1 text-sm font-semibold">{p.name}</h3>
        <div className="flex items-center justify-between text-xs text-graphite">
          <span dir="ltr" className="font-mono text-[11px] text-taupe">{p.sku}</span>
          {p.price != null && (
            <span className="font-semibold text-ink">
              {p.price} {currency}/م²
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
