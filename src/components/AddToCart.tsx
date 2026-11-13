"use client";
import { useState } from "react";
import Link from "next/link";
import { Check, Plus } from "lucide-react";
import type { ProductDTO } from "@/lib/products";
import { cart } from "@/lib/cart";
import { makeCartItem } from "@/lib/cart-helpers";
import { computeQuantity } from "@/lib/quantity";

export function AddToCart({ product: p, wastePercent }: { product: ProductDTO; wastePercent: number }) {
  const canWall = p.usages.includes("wall") || p.usages.includes("bathroom") || p.usages.includes("kitchen");
  const canFloor = p.usages.includes("floor") || p.usages.includes("outdoor") || !canWall;
  const [usage, setUsage] = useState<"floor" | "wall">(canFloor ? "floor" : "wall");
  const [area, setArea] = useState("");
  const [notes, setNotes] = useState("");
  const [added, setAdded] = useState(false);
  const a = parseFloat(area) || 0;
  const q = computeQuantity({ baseSqm: a, tileWidthCm: p.size.widthCm, tileLengthCm: p.size.lengthCm, wastePercent, tilesPerBox: p.tilesPerBox, sqmPerBox: p.sqmPerBox });

  return (
    <div className="card space-y-4 p-5">
      <h3 className="font-semibold">أضف إلى قائمة الطلب</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label">الاستخدام</label>
          <div className="flex gap-2">
            {canFloor && <button type="button" onClick={() => setUsage("floor")} className={`chip flex-1 justify-center py-2 ${usage === "floor" ? "chip-active" : ""}`}>أرضية</button>}
            {canWall && <button type="button" onClick={() => setUsage("wall")} className={`chip flex-1 justify-center py-2 ${usage === "wall" ? "chip-active" : ""}`}>جدار</button>}
          </div>
        </div>
        <div>
          <label className="label">المساحة (م²)</label>
          <input className="input" inputMode="decimal" value={area} onChange={(e) => setArea(e.target.value)} placeholder="مثال: 20" />
        </div>
      </div>
      {a > 0 && (
        <p className="rounded-xl bg-sand px-3 py-2 text-xs leading-6">
          مع هدر {wastePercent}%: <b>{q.totalSqm} م²</b> = <b>{q.tiles} بلاطة</b>
          {q.boxes != null && <> = <b>{q.boxes} كرتون</b></>}
        </p>
      )}
      <textarea className="input" rows={2} placeholder="ملاحظات (اختياري)" value={notes} onChange={(e) => setNotes(e.target.value)} />
      <div className="flex flex-wrap items-center gap-3">
        <button
          className="btn-primary"
          onClick={() => {
            cart.add(makeCartItem(p, { usage, baseSqm: a, wastePercent, notes, source: "catalog" }));
            setAdded(true);
          }}
        >
          {added ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />} {added ? "أُضيف — أضف مرة أخرى" : "أضف إلى الطلب"}
        </button>
        {added && <Link href="/cart" className="text-sm text-bronze underline">عرض قائمة الطلب</Link>}
        <span className="text-xs text-taupe">لا تعرف المساحة؟ أضفه الآن وحدد الكمية لاحقًا.</span>
      </div>
    </div>
  );
}
