import Link from "next/link";
import { listForVisualizer } from "@/lib/products";
import { getSettings } from "@/lib/settings";
import { Studio } from "@/components/visualizer/Studio";

export const metadata = { title: "جرّب البورسلان على جدران الحمام" };
export const dynamic = "force-dynamic";

export default async function BathroomPage({ searchParams }: { searchParams: Promise<{ product?: string }> }) {
  const { product } = await searchParams;
  const [products, s] = await Promise.all([listForVisualizer(), getSettings()]);
  return (
    <div className="container-x py-10">
      <div className="mb-8 space-y-2">
        <p className="eyebrow">تجربة الخامات على صورتك الأصلية</p>
        <h1 className="section-title">جرّب البورسلان على جدران وأرضية الحمام</h1>
        <p className="max-w-3xl text-sm leading-7 text-taupe">
          اختر صنفًا لكل جدار، وصنفًا مختلفًا لمنطقة الدش والأرضية، وقسّم الجدار إلى جزء سفلي وعلوي بارتفاع تحدده. هذه الأداة تطبّق الخامات على صورتك كما هي —
          أما إعادة تصميم الحمام بالكامل فمن خلال <Link href="/designer" className="underline">مصمم الحمامات الذكي</Link>.
        </p>
      </div>
      <Studio mode="bathroom" products={products} initialProductId={product} wastePercent={s.wastePercent} />
    </div>
  );
}
