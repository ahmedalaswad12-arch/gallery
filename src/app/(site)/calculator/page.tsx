import { listProducts } from "@/lib/products";
import { getSettings } from "@/lib/settings";
import { CalculatorClient } from "./CalculatorClient";

export const metadata = { title: "حاسبة كميات البورسلان والسيراميك" };
export const dynamic = "force-dynamic";

export default async function CalculatorPage({ searchParams }: { searchParams: Promise<{ product?: string }> }) {
  const { product } = await searchParams;
  const [{ items }, s] = await Promise.all([listProducts({}, 500), getSettings()]);
  return (
    <div className="container-x py-10">
      <div className="mb-8 space-y-2">
        <p className="eyebrow">احسب قبل أن تشتري</p>
        <h1 className="section-title">حاسبة كميات البلاط</h1>
        <p className="max-w-2xl text-sm leading-7 text-taupe">أضف غرفة أو أكثر، أو جدرانًا مع خصم الأبواب والنوافذ، وستحصل على المساحة وعدد البلاطات والكراتين شاملة {s.wastePercent}% هدر وقص.</p>
      </div>
      <CalculatorClient products={items} initialProductId={product} wastePercent={s.wastePercent} currency={s.currency} />
    </div>
  );
}
