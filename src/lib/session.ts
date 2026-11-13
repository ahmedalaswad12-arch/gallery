import { cookies, headers } from "next/headers";

export const SESSION_COOKIE = "cg_sid";

/** معرّف زائر مجهول (يُضبط في middleware) يُستخدم لملكية الصور وحدود الاستخدام والتقارير */
export async function getVisitorId(): Promise<string> {
  const c = await cookies();
  const v = c.get(SESSION_COOKIE)?.value;
  if (v && /^[a-f0-9-]{36}$/.test(v)) return v;
  const h = await headers();
  return h.get("x-cg-sid") ?? "anonymous";
}

export async function getClientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "local").trim();
}
