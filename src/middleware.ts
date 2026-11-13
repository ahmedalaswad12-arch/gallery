import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const SID = "cg_sid";
const ADMIN = "cg_admin";

async function isStaff(req: NextRequest) {
  const t = req.cookies.get(ADMIN)?.value;
  if (!t) return false;
  try {
    await jwtVerify(t, new TextEncoder().encode(process.env.AUTH_SECRET!));
    return true;
  } catch {
    return false;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const needsStaff =
    (pathname.startsWith("/admin") && !pathname.startsWith("/admin/login")) || pathname.startsWith("/api/admin");
  if (needsStaff && !(await isStaff(req))) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    const url = req.nextUrl.clone();
    url.pathname = "/admin/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  let sid = req.cookies.get(SID)?.value;
  const fresh = !sid;
  if (!sid) sid = crypto.randomUUID();
  const reqHeaders = new Headers(req.headers);
  reqHeaders.set("x-cg-sid", sid);
  const res = NextResponse.next({ request: { headers: reqHeaders } });
  if (fresh) {
    res.cookies.set(SID, sid, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 180,
      path: "/",
    });
  }
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/files).*)"],
};
