import { requireStaff } from "@/lib/auth";
import { filterOptions } from "@/lib/products";
import { prisma } from "@/lib/db";
import { ProductForm } from "../ProductForm";

export default async function NewProduct() {
  await requireStaff("products");
  const o = await filterOptions();
  const brands = await prisma.brand.findMany({ orderBy: { name: "asc" } });
  return (
    <div className="space-y-5">
      <h1 className="font-display text-2xl font-bold">إضافة صنف جديد</h1>
      <ProductForm opts={{ ...o, brands }} />
    </div>
  );
}
