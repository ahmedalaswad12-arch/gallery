"use client";
import Link from "next/link";
import { useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

type B = { id: string; name: string; slug: string; logo: string; count: number };

export function BrandStrip({ brands }: { brands: B[] }) {
  const ref = useRef<HTMLDivElement>(null);
  if (!brands.length) return null;
  const scroll = (d: number) => ref.current?.scrollBy({ left: d * 320, behavior: "smooth" });
  return (
    <div className="relative">
      <button onClick={() => scroll(1)} className="btn-ghost absolute -start-2 top-1/2 z-10 !hidden !p-2 -translate-y-1/2 sm:!inline-flex" aria-label="السابق">
        <ChevronRight className="h-4 w-4" />
      </button>
      <div ref={ref} className="no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-4 px-1 py-2">
        {brands.map((b) => (
          <Link
            key={b.id}
            href={`/products?brand=${b.slug}`}
            className="group flex w-44 shrink-0 snap-start flex-col items-center gap-2 rounded-2xl border border-stone/70 bg-white p-4 transition hover:-translate-y-0.5 hover:border-bronze hover:shadow-md sm:w-52"
            title={`جميع منتجات ${b.name}`}
          >
            <div className="flex h-16 w-full items-center justify-center">
              {b.logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={b.logo} alt={b.name} className="max-h-16 max-w-full object-contain grayscale transition group-hover:grayscale-0" loading="lazy" />
              ) : (
                <span className="font-display text-lg">{b.name}</span>
              )}
            </div>
            <span className="text-xs text-taupe">{b.count} صنف</span>
          </Link>
        ))}
      </div>
      <button onClick={() => scroll(-1)} className="btn-ghost absolute -end-2 top-1/2 z-10 !hidden !p-2 -translate-y-1/2 sm:!inline-flex" aria-label="التالي">
        <ChevronLeft className="h-4 w-4" />
      </button>
    </div>
  );
}
