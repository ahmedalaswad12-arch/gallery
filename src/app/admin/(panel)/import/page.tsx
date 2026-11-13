import { requireStaff } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ImportForm } from "./ImportForm";
import { BulkImages } from "./BulkImages";

export default async function ImportPage() {
  await requireStaff("products");
  const brands = await prisma.brand.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } });
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">استيراد الأصناف والصور دفعة واحدة</h1>
      <section className="card space-y-4 p-5">
        <h2 className="font-semibold">١. استيراد الأصناف من Excel</h2>
        <ol className="list-inside list-decimal space-y-1 text-sm text-graphite">
          <li>نزّل القالب واملأ صفًا لكل صنف (الشركة يجب أن تكون مضافة مسبقًا في صفحة الشركات).</li>
          <li>ارفع الملف واضغط «معاينة» للتحقق من الأخطاء دون حفظ.</li>
          <li>إذا كانت المعاينة سليمة اضغط «استيراد فعلي». الأصناف الموجودة (نفس الشركة ورقم الصنف) تُحدَّث.</li>
        </ol>
        <a href="/api/admin/import/template" className="btn-ghost btn-sm">⬇ تنزيل قالب Excel</a>
        <ImportForm />
      </section>
      <section className="card space-y-4 p-5">
        <h2 className="font-semibold">٢. رفع صور الكتالوج والخامات بالجملة</h2>
        <p className="text-sm leading-7 text-graphite">
          سمِّ كل صورة برقم الصنف ليتم ربطها تلقائيًا: <code dir="ltr">DA-1001.jpg</code> ← صورة كتالوج، <code dir="ltr">DA-1001_texture.jpg</code> ← خامة المحاكاة، <code dir="ltr">DA-1001_2.jpg</code> ← صورة عرض إضافية.
        </p>
        <BulkImages brands={brands} />
      </section>
    </div>
  );
}
