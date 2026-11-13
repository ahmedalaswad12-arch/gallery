"use client";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { ProductDTO } from "@/lib/products";

export function ProductPicker({ products, usage, selectedId, onSelect }: { products: ProductDTO[]; usage?: "floor" | "wall"; selectedId?: string; onSelect: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [onlyUsage, setOnlyUsage] = useState(true);
  const [brand, setBrand] = useState("");
  const brands = useMemo(() => [...new Map(products.map((p) => [p.brand.slug, p.brand])).values()], [products]);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return products.filter((p) => {
      if (brand && p.brand.slug !== brand) return false;
      if (onlyUsage && usage) {
        const ok = usage === "floor" ? p.usages.some((u) => u === "floor" || u === "outdoor") : p.usages.some((u) => u === "wall" || u === "bathroom" || u === "kitchen");
        if (!ok) return false;
      }
      return !s || p.name.toLowerCase().includes(s) || p.sku.toLowerCase().includes(s) || p.brand.name.toLowerCase().includes(s);
    });
  }, [products, q, brand, onlyUsage, usage]);
  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="absolute top-2.5 start-3 h-4 w-4 text-taupe" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالاسم أو رقم الصنف" className="input !py-2 ps-9" />
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <select value={brand} onChange={(e) => setBrand(e.target.value)} className="input !w-auto !px-2 !py-1 text-xs">
          <option value="">كل الشركات</option>
          {brands.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}
        </select>
        {usage && (
          <label className="flex items-center gap-1"><input type="checkbox" checked={onlyUsage} onChange={(e) => setOnlyUsage(e.target.checked)} /> المناسب {usage === "floor" ? "للأرضيات" : "للجدران"} فقط</label>
        )}
      </div>
      <div className="grid max-h-72 grid-cols-3 gap-2 overflow-y-auto p-0.5 sm:grid-cols-4 xl:grid-cols-3">
        {list.map((p) => (
          <button key={p.id} onClick={() => onSelect(p.id)} title={`${p.name} — ${p.sku}`} className={`overflow-hidden rounded-xl border-2 bg-white text-start transition ${p.id === selectedId ? "border-bronze ring-2 ring-bronze/30" : "border-transparent hover:border-stone"}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.thumb} alt={p.name} loading="lazy" className="aspect-square w-full object-cover" />
            <div className="p-1.5">
              <p className="line-clamp-1 text-[10px] font-semibold">{p.name}</p>
              <p className="text-[9px] text-taupe">{p.size.label}</p>
            </div>
          </button>
        ))}
        {list.length === 0 && <p className="col-span-full py-6 text-center text-xs text-taupe">لا توجد أصناف مطابقة</p>}
      </div>
    </div>
  );
}
