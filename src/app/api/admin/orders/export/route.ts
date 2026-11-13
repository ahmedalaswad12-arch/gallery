import { NextRequest, NextResponse } from "next/server";
import { getStaff, hasPerm } from "@/lib/auth";
import { ordersWorkbook } from "@/lib/orders-export";

export async function GET(req: NextRequest) {
  const s = await getStaff();
  if (!s || !hasPerm(s, "export")) return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
  const id = req.nextUrl.searchParams.get("id");
  const buf = await ordersWorkbook(id ? [id] : undefined);
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${id ? "order" : "orders"}-${new Date().toISOString().slice(0, 10)}.xlsx"`,
    },
  });
}
