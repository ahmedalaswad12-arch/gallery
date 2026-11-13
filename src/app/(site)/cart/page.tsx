import { getSettings } from "@/lib/settings";
import { CartClient } from "./CartClient";

export const metadata = { title: "قائمة طلباتي" };
export const dynamic = "force-dynamic";

export default async function CartPage() {
  const s = await getSettings();
  return (
    <div className="container-x py-10">
      <div className="mb-8 space-y-2">
        <p className="eyebrow">الخطوة الأخيرة</p>
        <h1 className="section-title">قائمة طلباتي</h1>
        <p className="text-sm text-taupe">راجع الأصناف والكميات، ثم أرسل طلبك لفريق مبيعات سيراميك غاليري.</p>
      </div>
      <CartClient wastePercent={s.wastePercent} currency={s.currency} />
    </div>
  );
}
