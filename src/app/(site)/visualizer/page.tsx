import { listForVisualizer } from "@/lib/products";
import { getSettings } from "@/lib/settings";
import { Studio } from "@/components/visualizer/Studio";

export const metadata = { title: "جرّب البورسلان على أرضيتك" };
export const dynamic = "force-dynamic";

export default async function VisualizerPage({ searchParams }: { searchParams: Promise<{ product?: string }> }) {
  const { product } = await searchParams;
  const [products, s] = await Promise.all([listForVisualizer(), getSettings()]);
  return (
    <div className="container-x py-10">
      <div className="mb-8 space-y-2">
        <p className="eyebrow">تجربة افتراضية</p>
        <h1 className="section-title">جرّب البورسلان على أرضية غرفتك</h1>
        <p className="max-w-2xl text-sm leading-7 text-taupe">ارفع صورة، وسيتعرّف النظام على الأرضية ويطبّق الصنف عليها فقط مع الحفاظ على الأثاث والجدران والإضاءة والظلال. غيّر الصنف واتجاه التركيب مباشرة دون إعادة الرفع.</p>
      </div>
      <Studio mode="floor" products={products} initialProductId={product} wastePercent={s.wastePercent} />
    </div>
  );
}
