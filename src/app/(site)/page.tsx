import Link from "next/link";
import { ArrowLeft, Calculator, Camera, Sparkles, Bath, Send } from "lucide-react";
import { prisma } from "@/lib/db";
import { fileUrl } from "@/lib/storage";
import { productInclude, toDTO } from "@/lib/products";
import { BrandStrip } from "@/components/BrandStrip";
import { ProductCard } from "@/components/ProductCard";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function Home() {
  const pub = { published: true, brand: { contracted: true } };
  const [brands, popular, latest, settings, hero] = await Promise.all([
    prisma.brand.findMany({
      where: { contracted: true },
      orderBy: { sortOrder: "asc" },
      include: { _count: { select: { products: { where: { published: true } } } } },
    }),
    prisma.product.findMany({ where: pub, include: productInclude, orderBy: [{ views: "desc" }], take: 8 }),
    prisma.product.findMany({ where: pub, include: productInclude, orderBy: [{ createdAt: "desc" }], take: 8 }),
    getSettings(),
    prisma.product.findFirst({ where: { ...pub, featured: true, images: { some: { kind: "TEXTURE" } } }, include: productInclude, orderBy: { updatedAt: "desc" } }),
  ]);
  const heroTex = hero ? toDTO(hero).textureUrl : "";

  return (
    <>
      {/* البطل */}
      <section className="relative overflow-hidden bg-ink text-ivory">
        {heroTex && (
          <div className="absolute inset-0 opacity-30" style={{ backgroundImage: `url(${heroTex})`, backgroundSize: "380px", filter: "grayscale(.2)" }} />
        )}
        <div className="absolute inset-0 bg-gradient-to-l from-ink via-ink/85 to-ink/40" />
        <div className="container-x relative grid gap-10 py-20 md:py-28 lg:grid-cols-2">
          <div className="space-y-6">
            <p className="eyebrow">CERAMIC GALLERY · معرض البورسلان الفاخر</p>
            <h1 className="font-display text-4xl leading-tight font-bold sm:text-5xl">
              شاهد البلاط في منزلك
              <br />
              <span className="text-bronze">قبل أن تشتريه</span>
            </h1>
            <p className="max-w-xl text-base leading-8 text-stone">
              ارفع صورة غرفتك أو دورة المياه، واختر من أصناف الشركات المتعاقد معها، وشاهد النتيجة فورًا بمنظور واقعي. ثم احسب الكميات وأرسل طلبك لفريق المبيعات بضغطة واحدة.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/visualizer" className="btn-bronze !px-6 !py-3"><Camera className="h-4 w-4" /> جرّب البورسلان على أرضيتك</Link>
              <Link href="/products" className="btn !border !border-white/30 !px-6 !py-3 text-ivory hover:bg-white/10">تصفح المنتجات</Link>
            </div>
          </div>
        </div>
      </section>

      {/* الشركات */}
      <section className="container-x -mt-10 relative z-10">
        <div className="card p-5 sm:p-6">
          <div className="mb-3 flex items-end justify-between">
            <div>
              <p className="eyebrow">شركاؤنا</p>
              <h2 className="font-display text-xl font-bold">الشركات المتعاقد معها</h2>
            </div>
            <Link href="/products" className="text-xs text-taupe hover:text-ink">كل المنتجات ←</Link>
          </div>
          <BrandStrip brands={brands.map((b) => ({ id: b.id, name: b.name, slug: b.slug, logo: fileUrl(b.logoPath), count: b._count.products }))} />
        </div>
      </section>

      {/* الأدوات */}
      <section className="container-x mt-20 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
        {[
          { href: "/visualizer", icon: Camera, title: "جرّب على أرضيتك", text: "ارفع صورة الغرفة وطبّق أي صنف على الأرضية فقط مع الحفاظ على الأثاث والإضاءة." },
          { href: "/bathroom", icon: Bath, title: "جرّب على جدران الحمام", text: "صنف للأرضية وآخر لكل جدار ومنطقة الدش، مع تقسيم الجدار إلى سفلي وعلوي." },
          { href: "/designer", icon: Sparkles, title: "مصمم الحمامات الذكي", text: "اختر النمط والألوان والأصناف، واحصل على تصور كامل بقائمة مواد حقيقية." },
          { href: "/calculator", icon: Calculator, title: "حاسبة الكميات", text: "احسب الأمتار والبلاطات والكراتين مع نسبة هدر وقص 10% تلقائيًا." },
        ].map((f) => (
          <Link key={f.href} href={f.href} className="card group p-6 transition hover:border-bronze hover:shadow-lg">
            <f.icon className="h-8 w-8 text-bronze" />
            <h3 className="mt-4 font-display text-lg font-bold">{f.title}</h3>
            <p className="mt-2 text-sm leading-7 text-graphite">{f.text}</p>
            <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-bronze">ابدأ الآن <ArrowLeft className="h-4 w-4 transition group-hover:-translate-x-1" /></span>
          </Link>
        ))}
      </section>

      {popular.length > 0 && (
        <section className="container-x mt-20">
          <div className="mb-6 flex items-end justify-between">
            <div><p className="eyebrow">الأكثر اهتمامًا</p><h2 className="section-title">الأصناف الأكثر مشاهدة</h2></div>
            <Link href="/products?sort=popular" className="btn-ghost btn-sm">عرض الكل</Link>
          </div>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            {popular.map((p) => <ProductCard key={p.id} p={toDTO(p)} currency={settings.currency} />)}
          </div>
        </section>
      )}

      {/* قسم التجربة */}
      <section className="container-x mt-20">
        <div className="grid overflow-hidden rounded-3xl bg-sand md:grid-cols-2">
          <div className="space-y-5 p-8 sm:p-12">
            <p className="eyebrow">الميزة الأهم</p>
            <h2 className="section-title">جرّب البورسلان على منزلك</h2>
            <ol className="space-y-3 text-sm leading-7 text-graphite">
              <li>١. صوّر غرفتك أو صالتك بالجوال وارفع الصورة.</li>
              <li>٢. يتعرّف النظام على الأرضية تلقائيًا ويمكنك تعديلها بالفرشاة.</li>
              <li>٣. اختر الصنف وغيّر اتجاه التركيب والنمط والحجم مباشرة.</li>
              <li>٤. قارن قبل وبعد، واحفظ الصورة أو أضفها لطلبك.</li>
            </ol>
            <Link href="/visualizer" className="btn-primary"><Camera className="h-4 w-4" /> ابدأ التجربة</Link>
          </div>
          <div className="relative min-h-64 bg-cover bg-center" style={{ backgroundImage: heroTex ? `url(${heroTex})` : undefined }}>
            <div className="absolute inset-0 bg-gradient-to-t from-black/30 to-transparent" />
          </div>
        </div>
      </section>

      <section className="container-x mt-20 grid gap-6 lg:grid-cols-2">
        <div className="card space-y-4 p-8">
          <Sparkles className="h-8 w-8 text-bronze" />
          <h2 className="section-title">صمّم دورة المياه بالذكاء الاصطناعي</h2>
          <p className="text-sm leading-7 text-graphite">اختر النمط (مودرن، كلاسيك، فندقي فاخر، رخام طبيعي، Minimalist، دافئ) وألوانك المفضلة، وسيُنشأ لك تصور كامل يستخدم أصنافًا حقيقية من المعرض مع أكوادها وكمياتها التقديرية.</p>
          <Link href="/designer" className="btn-bronze">صمّم حمامك</Link>
        </div>
        <div className="card space-y-4 p-8">
          <Calculator className="h-8 w-8 text-bronze" />
          <h2 className="section-title">احسب كمياتك بدقة</h2>
          <p className="text-sm leading-7 text-graphite">أدخل أبعاد كل غرفة أو جدار (مع خصم الأبواب والنوافذ)، واختر الصنف، لتحصل على الأمتار وعدد البلاطات والكراتين شاملة {settings.wastePercent}% هدر وقص.</p>
          <Link href="/calculator" className="btn-primary">افتح الحاسبة</Link>
        </div>
      </section>

      {latest.length > 0 && (
        <section className="container-x mt-20">
          <div className="mb-6 flex items-end justify-between">
            <div><p className="eyebrow">وصل حديثًا</p><h2 className="section-title">أحدث المنتجات</h2></div>
            <Link href="/products" className="btn-ghost btn-sm">عرض الكل</Link>
          </div>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            {latest.map((p) => <ProductCard key={p.id} p={toDTO(p)} currency={settings.currency} />)}
          </div>
        </section>
      )}

      <section className="container-x mt-20">
        <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-ink p-8 text-ivory sm:p-12 md:flex-row md:items-center">
          <div className="space-y-2">
            <h2 className="section-title">اطلب عرض سعر متكامل</h2>
            <p className="text-sm text-stone">أضف الأصناف إلى قائمة طلباتك مع الكميات، وسيتواصل معك فريق المبيعات خلال وقت قصير.</p>
          </div>
          <Link href="/cart" className="btn-bronze !px-7 !py-3"><Send className="h-4 w-4" /> طلب عرض سعر</Link>
        </div>
      </section>
    </>
  );
}
