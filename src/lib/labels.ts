export const USAGES: Record<string, string> = {
  floor: "أرضيات",
  wall: "جدران",
  outdoor: "خارجي",
  bathroom: "حمامات",
  kitchen: "مطابخ",
};

export const STYLES: Record<string, string> = {
  modern: "مودرن",
  classic: "كلاسيك",
  luxury: "فندقي فاخر",
  marble: "رخام طبيعي",
  minimal: "Minimalist",
  warm: "تصميم دافئ",
};

export const PRODUCT_STATUS: Record<string, string> = {
  AVAILABLE: "متوفر",
  OUT_OF_STOCK: "غير متوفر",
  ON_ORDER: "حسب الطلب",
};

export const ORDER_STATUS: Record<string, string> = {
  NEW: "جديد",
  CONTACTING: "جاري التواصل",
  QUOTE_SENT: "تم إرسال عرض السعر",
  AWAITING_APPROVAL: "بانتظار موافقة العميل",
  SOLD: "تم البيع",
  CANCELLED: "ملغي",
};

export const ORDER_STATUS_COLOR: Record<string, string> = {
  NEW: "bg-sky-100 text-sky-800",
  CONTACTING: "bg-amber-100 text-amber-800",
  QUOTE_SENT: "bg-violet-100 text-violet-800",
  AWAITING_APPROVAL: "bg-orange-100 text-orange-800",
  SOLD: "bg-emerald-100 text-emerald-800",
  CANCELLED: "bg-stone-200 text-stone-600",
};

export const PROJECT_TYPES: Record<string, string> = {
  house: "منزل",
  villa: "فيلا",
  apartment: "شقة",
  commercial: "مشروع تجاري",
};

export const REQUEST_TYPES: Record<string, string> = {
  inquiry: "استفسار",
  quote: "تسعير",
  purchase: "شراء",
};

export const IMAGE_KINDS: Record<string, string> = {
  CATALOG: "صورة كتالوج",
  GALLERY: "صورة عرض",
  TEXTURE: "خامة للمحاكاة",
};

/** يعزل النص اتجاهيًا ليظهر المقاس 60×120 بنفس الترتيب داخل الواجهة العربية */
export const ltr = (s: string) => `\u2066${s}\u2069`;
