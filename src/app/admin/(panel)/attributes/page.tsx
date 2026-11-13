import { requireStaff } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AttrForm } from "./AttrForm";
import { deleteAttr } from "../../actions/catalog";

export default async function AttributesPage() {
  await requireStaff("products");
  const [cats, sizes, finishes, colors] = await Promise.all([
    prisma.category.findMany({ orderBy: { sortOrder: "asc" }, include: { _count: { select: { products: true } } } }),
    prisma.tileSize.findMany({ orderBy: [{ widthCm: "asc" }, { lengthCm: "asc" }], include: { _count: { select: { products: true } } } }),
    prisma.finish.findMany({ include: { _count: { select: { products: true } } } }),
    prisma.color.findMany({ include: { _count: { select: { products: true } } } }),
  ]);
  const Item = ({ kind, id, label, count, extra }: { kind: "category" | "size" | "finish" | "color"; id: string; label: string; count: number; extra?: React.ReactNode }) => (
    <li className="flex items-center justify-between gap-2 py-2 text-sm">
      <span className="flex items-center gap-2">{extra}{label} <span className="text-xs text-taupe">({count})</span></span>
      {count === 0 && <form action={deleteAttr.bind(null, kind, id)}><button className="text-xs text-red-700">حذف</button></form>}
    </li>
  );
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">التصنيفات والمقاسات والتشطيبات والألوان</h1>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card p-5"><h2 className="mb-3 font-semibold">التصنيفات (المظهر)</h2><AttrForm kind="category" /><ul className="mt-3 divide-y divide-stone/60">{cats.map((c) => <Item key={c.id} kind="category" id={c.id} label={c.name} count={c._count.products} />)}</ul></section>
        <section className="card p-5"><h2 className="mb-3 font-semibold">المقاسات (سم)</h2><AttrForm kind="size" /><ul className="mt-3 divide-y divide-stone/60">{sizes.map((c) => <Item key={c.id} kind="size" id={c.id} label={"\u2066" + c.label + "\u2069"} count={c._count.products} />)}</ul></section>
        <section className="card p-5"><h2 className="mb-3 font-semibold">التشطيبات</h2><AttrForm kind="finish" /><ul className="mt-3 divide-y divide-stone/60">{finishes.map((c) => <Item key={c.id} kind="finish" id={c.id} label={`${c.name} · ${c.sheen === "glossy" ? "لامع" : c.sheen === "satin" ? "نصف لامع" : "مطفي"} في المحاكاة`} count={c._count.products} />)}</ul></section>
        <section className="card p-5"><h2 className="mb-3 font-semibold">الألوان</h2><AttrForm kind="color" /><ul className="mt-3 divide-y divide-stone/60">{colors.map((c) => <Item key={c.id} kind="color" id={c.id} label={c.name} count={c._count.products} extra={<span className="h-4 w-4 rounded-full border" style={{ background: c.hex }} />} />)}</ul></section>
      </div>
    </div>
  );
}
