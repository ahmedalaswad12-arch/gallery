import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { filterOptions } from "@/lib/products";
import { fileUrl } from "@/lib/storage";
import { ProductForm } from "../ProductForm";
import { ImageManager } from "./ImageManager";
import { deleteProduct } from "../../../actions/products";

export default async function EditProduct({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }> }) {
  await requireStaff("products");
  const { id } = await params;
  const { created } = await searchParams;
  const p = await prisma.product.findUnique({ where: { id }, include: { categories: true, images: { orderBy: { sortOrder: "asc" } } } });
  if (!p) notFound();
  const o = await filterOptions();
  const brands = await prisma.brand.findMany({ orderBy: { name: "asc" } });
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold">{p.name}</h1>
        <div className="flex gap-2">
          <Link href={`/products/${p.id}`} target="_blank" className="btn-ghost btn-sm">عرض في الموقع</Link>
          <form action={deleteProduct.bind(null, p.id)}><button className="btn-sm btn border border-red-200 text-red-700 hover:bg-red-50">حذف</button></form>
        </div>
      </div>
      {created && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">تم إنشاء الصنف. أضف الصور أدناه إن لم تكن قد أضفتها.</p>}
      <ImageManager
        productId={p.id}
        images={p.images.map((i) => ({ id: i.id, kind: i.kind, thumb: fileUrl(i.thumbPath), original: fileUrl(i.originalPath), w: i.width, h: i.height }))}
      />
      <ProductForm
        opts={{ ...o, brands }}
        v={{
          ...p,
          price: p.price != null ? Number(p.price) : null,
          categoryIds: p.categories.map((c) => c.categoryId),
        }}
      />
    </div>
  );
}
