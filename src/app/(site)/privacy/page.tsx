import { getSettings } from "@/lib/settings";

export const metadata = { title: "الخصوصية ومعالجة الصور" };

export default async function Privacy() {
  const s = await getSettings();
  return (
    <div className="container-x max-w-3xl space-y-6 py-12 text-sm leading-8">
      <h1 className="section-title">سياسة الخصوصية ومعالجة الصور</h1>
      <ul className="list-disc space-y-2 ps-5">
        <li>الصور التي ترفعها تُستخدم فقط لإظهار المعاينة لك ولإعداد طلبك.</li>
        <li><b>لا تُستخدم صورك لتدريب أي نموذج ذكاء اصطناعي.</b> وعند استخدام مزود خارجي للمعالجة نختار مزودين لا يستخدمون مدخلات الواجهات البرمجية للتدريب.</li>
        <li>نحذف بيانات الموقع الجغرافي (EXIF) من الصور فور رفعها.</li>
        <li>صورك محفوظة في مساحة خاصة لا يصل إليها إلا أنت (من نفس المتصفح) وموظفو المعرض المصرح لهم.</li>
        <li>لا تُرسل صورك الأصلية لفريق المبيعات إلا إذا وافقت صراحة عند إرسال الطلب.</li>
        <li>تُحذف الصور تلقائيًا بعد {s.uploadRetentionDays} يومًا ما لم تكن مرفقة بطلب قائم.</li>
        <li>لطلب حذف صورك أو بياناتك فورًا تواصل معنا عبر بيانات المعرض أسفل الصفحة.</li>
      </ul>
    </div>
  );
}
