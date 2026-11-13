import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const ADMIN_COOKIE = "cg_admin";

export type StaffSession = {
  uid: string;
  role: "ADMIN" | "SALES";
  name: string;
  canManageProducts: boolean;
  canExport: boolean;
};

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET غير مضبوط (32 حرفًا على الأقل)");
  return new TextEncoder().encode(s);
}

export async function signStaffToken(s: StaffSession) {
  return new SignJWT({ ...s })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(secret());
}

export async function verifyStaffToken(token?: string): Promise<StaffSession | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload as unknown as StaffSession;
  } catch {
    return null;
  }
}

export async function getStaff(): Promise<StaffSession | null> {
  const c = await cookies();
  return verifyStaffToken(c.get(ADMIN_COOKIE)?.value);
}

/** للاستخدام في صفحات وإجراءات الإدارة */
export async function requireStaff(perm?: "admin" | "products" | "export"): Promise<StaffSession> {
  const s = await getStaff();
  if (!s) redirect("/admin/login");
  if (perm && !hasPerm(s, perm)) redirect("/admin?denied=1");
  return s;
}

export function hasPerm(s: StaffSession, perm: "admin" | "products" | "export") {
  if (s.role === "ADMIN") return true;
  if (perm === "products") return s.canManageProducts;
  if (perm === "export") return s.canExport;
  return false;
}
