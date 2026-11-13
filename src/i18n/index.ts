// بنية جاهزة لدعم الإنجليزية مستقبلًا: أضف ملف en.ts وبدّل LOCALE حسب المسار أو الكوكي
import ar from "./ar";

export const LOCALE = { lang: "ar", dir: "rtl" as "rtl" | "ltr" };
export type Dict = typeof ar;
export const t = ar;
