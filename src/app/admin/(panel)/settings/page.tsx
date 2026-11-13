import { requireStaff } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { getImageGenProvider } from "@/lib/ai/generation";
import { getSegmentationProvider } from "@/lib/ai/segmentation";
import { SettingsForm } from "./SettingsForm";

export default async function SettingsPage() {
  await requireStaff("admin");
  const s = await getSettings();
  const integrations = [
    ["التعرف على الأرضيات", getSegmentationProvider().name === "replicate" ? "Replicate (ذكاء اصطناعي سحابي)" : "محلي (رؤية حاسوبية على الخادم — بدون تكلفة)"],
    ["توليد تصاميم الحمامات", getImageGenProvider().isGenerativeAI ? "OpenAI (ذكاء اصطناعي توليدي)" : "محلي (معاينة مفاهيمية بخامات حقيقية)"],
    ["البريد الإلكتروني (SMTP)", process.env.SMTP_HOST ? `مهيأ (${process.env.SMTP_HOST})` : "غير مهيأ — الإشعارات تُحفظ في سجل الطلب فقط"],
    ["WhatsApp Business API", process.env.WHATSAPP_ENABLED === "true" ? "مفعّل" : "غير مفعّل (جاهز للتفعيل)"],
    ["تخزين الصور", process.env.STORAGE_DRIVER === "s3" ? `S3 (${process.env.S3_BUCKET})` : "محلي (مجلد storage)"],
  ];
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">الإعدادات</h1>
      <section className="card p-5">
        <h2 className="mb-3 font-semibold">حالة التكاملات <span className="text-xs font-normal text-taupe">(تُضبط عبر متغيرات البيئة على الخادم — المفاتيح لا تظهر في الواجهة أبدًا)</span></h2>
        <dl className="divide-y divide-stone/60 text-sm">{integrations.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2"><dt className="text-taupe">{k}</dt><dd>{v}</dd></div>)}</dl>
      </section>
      <SettingsForm s={s} />
    </div>
  );
}
