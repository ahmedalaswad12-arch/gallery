import Link from "next/link";
import { listForVisualizer, filterOptions } from "@/lib/products";
import { getSettings } from "@/lib/settings";
import { getImageGenProvider } from "@/lib/ai/generation";
import { DesignerClient } from "./DesignerClient";

export const metadata = { title: "مصمم دورات المياه بالذكاء الاصطناعي" };
export const dynamic = "force-dynamic";

export default async function DesignerPage() {
  const [products, s, opts] = await Promise.all([listForVisualizer(), getSettings(), filterOptions()]);
  const provider = getImageGenProvider();
  return (
    <div className="container-x py-10">
      <div className="mb-8 space-y-2">
        <p className="eyebrow">إعادة تصميم كاملة</p>
        <h1 className="section-title">مصمم دورات المياه الذكي</h1>
        <p className="max-w-3xl text-sm leading-7 text-taupe">
          اختر النمط والألوان والأصناف، وسنُنشئ لك تصورًا متكاملًا لدورة المياه باستخدام أصناف حقيقية من معرضنا فقط — مع كود كل صنف وشركته والمساحة التقديرية.
          تختلف هذه الأداة عن <Link className="underline" href="/bathroom">تجربة الخامات على صورتك</Link> التي تحافظ على حمامك كما هو وتغيّر البلاط فقط.
        </p>
      </div>
      <DesignerClient products={products} colors={opts.colors.map((c) => ({ name: c.name, hex: c.hex }))} wastePercent={s.wastePercent} generative={provider.isGenerativeAI} limit={s.aiDailyLimitGenerate} />
    </div>
  );
}
