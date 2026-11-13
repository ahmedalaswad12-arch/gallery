import { NextResponse } from "next/server";
import { buildTemplate } from "@/lib/excel-import";

export async function GET() {
  const buf = await buildTemplate();
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="ceramic-gallery-products-template.xlsx"`,
    },
  });
}
