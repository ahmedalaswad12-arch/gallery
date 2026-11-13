import Link from "next/link";
import { notFound } from "next/navigation";
import { Camera, Bath, Calculator } from "lucide-react";
import { prisma } from "@/lib/db";
import { productInclude, toDTO } from "@/lib/products";
import { getSettings } from "@/lib/settings";
import { getVisitorId } from "@/lib/session";
import { USAGES, STYLES } from "@/lib/labels";
import { StatusBadge } from "@/components/ProductCard";
import { ProductGallery } from "./ProductGallery";
import { AddToCart } from "@/components/AddToCart";

export const dynamic = "force-dynamic";

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const row = await prisma.product.findFirst({ where: { id, published: true, brand: { contracted: true } }, include: productInclude });
  if (!row) notFound();
  const p = toDTO(row);
  const settings = await getSettings();
  // تسجيل المشاهدة
  const sid = await getVisitorId();
  await prisma.$transaction([
    prisma.product.update({ where: { id }, data: { views: { increment: 1 } } }),
    prisma.event.create({ data: { type: "view", productId: id, sessionId: sid } }),
  ]);
  const specs: [string, React.ReactNode][] = [
    ["الشركة المصنعة", <Link key="b" className="underline" href={`/products?brand=${p.brand.slug}`}>{p.brand.name}</Link>],
    ["رقم الصنف", <span key="s" dir="ltr" className="font-mono">{p.sku}</span>],
    ["الكود المرجعي", p.refCode ? <span key="r" dir="ltr" className="font-mono">{p.refCode}</span> : "—"],
    ["المقاس", `${p.size.label} سم`],
    ["التشطيب", p.finish?.name ?? "—"],
    ["اللون", p.color?.name ?? "—"],
    ["الاستخدام", p.usages.map((u) => USAGES[u]).join("، ") || "—"],
    ["التصنيف", p.categories.map((c) => c.name).join("، ") || "—"],
    ["بلاطات في الكرتون", p.tilesPerBox ?? "—"],
    ["م² في الكرتون", p.sqmPerBox ?? "—"],
  ];
  return (
    <div className="container-x py-10">
      <nav className="mb-6 text-xs text-taupe"><Link href="/products">المنتجات</Link> / {p.brand.name} / {p.name}</nav>
      <div className="grid gap-10 lg:grid-cols-2">
        <ProductGallery images={p.gallery} name={p.name} />
        <div className="space-y-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2"><span className="text-sm text-taupe">{p.brand.name}</span><StatusBadge status={p.status} />{p.isDemo && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] text-amber-800">صنف تجريبي</span>}</div>
            <h1 className="font-display text-3xl font-bold">{p.name}</h1>
            {p.price != null && <p className="text-xl font-semibold">{p.price} {settings.currency} <span className="text-sm font-normal text-taupe">/ م²</span></p>}
          </div>
          {p.description && <p className="text-sm leading-7 text-graphite">{p.description}</p>}
          <dl className="card divide-y divide-stone/60 text-sm">
            {specs.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 px-4 py-2.5"><dt className="text-taupe">{k}</dt><dd className="text-end">{v}</dd></div>
            ))}
          </dl>
          {p.styleTags.length > 0 && <div className="flex flex-wrap gap-1.5">{p.styleTags.map((s) => <span key={s} className="chip">{STYLES[s] ?? s}</span>)}</div>}
          <div className="grid gap-2 sm:grid-cols-3">
            <Link href={`/visualizer?product=${p.id}`} className="btn-bronze"><Camera className="h-4 w-4" /> جرّبه على أرضيتك</Link>
            <Link href={`/bathroom?product=${p.id}`} className="btn-ghost"><Bath className="h-4 w-4" /> جرّبه على حمامك</Link>
            <Link href={`/calculator?product=${p.id}`} className="btn-ghost"><Calculator className="h-4 w-4" /> احسب الكمية</Link>
          </div>
          <AddToCart product={p} wastePercent={settings.wastePercent} />
        </div>
      </div>
    </div>
  );
}
