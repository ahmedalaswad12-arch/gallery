"use server";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { importProducts, type ImportRowResult } from "@/lib/excel-import";

export async function runImport(_: unknown, fd: FormData): Promise<{ error?: string; results?: ImportRowResult[]; committed?: boolean } | null> {
  await requireStaff("products");
  const f = fd.get("file") as File | null;
  if (!f || typeof f === "string" || f.size === 0) return { error: "اختر ملف Excel" };
  if (!/\.xlsx$/i.test(f.name)) return { error: "الملف يجب أن يكون بصيغة .xlsx" };
  const commit = fd.get("commit") === "1";
  try {
    const results = await importProducts(Buffer.from(await f.arrayBuffer()), commit);
    if (commit) revalidatePath("/admin/products");
    return { results, committed: commit };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
