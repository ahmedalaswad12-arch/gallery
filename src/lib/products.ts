import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { fileUrl } from "./storage";
import { ltr } from "./labels";

export const productInclude = {
  brand: true,
  size: true,
  finish: true,
  color: true,
  categories: { include: { category: true } },
  images: { orderBy: { sortOrder: "asc" } },
} satisfies Prisma.ProductInclude;

export type ProductRow = Prisma.ProductGetPayload<{ include: typeof productInclude }>;

export type ProductDTO = {
  id: string;
  name: string;
  sku: string;
  refCode: string | null;
  description: string | null;
  brand: { id: string; name: string; slug: string };
  size: { label: string; widthCm: number; lengthCm: number };
  finish: { name: string; sheen: string } | null;
  color: { name: string; hex: string } | null;
  categories: { name: string; slug: string }[];
  usages: string[];
  styleTags: string[];
  price: number | null;
  status: string;
  tilesPerBox: number | null;
  sqmPerBox: number | null;
  thumb: string;
  image: string;
  textureUrl: string;
  hasTexture: boolean;
  gallery: { kind: string; preview: string; thumb: string; original: string }[];
  isDemo: boolean;
};

export function toDTO(p: ProductRow): ProductDTO {
  const tex = p.images.find((i) => i.kind === "TEXTURE");
  const main = p.images.find((i) => i.kind === "CATALOG") ?? p.images.find((i) => i.kind === "GALLERY") ?? tex;
  return {
    id: p.id,
    name: p.name,
    sku: p.sku,
    refCode: p.refCode,
    description: p.description,
    brand: { id: p.brand.id, name: p.brand.name, slug: p.brand.slug },
    size: { label: ltr(p.size.label), widthCm: p.size.widthCm, lengthCm: p.size.lengthCm },
    finish: p.finish ? { name: p.finish.name, sheen: p.finish.sheen } : null,
    color: p.color ? { name: p.color.name, hex: p.color.hex } : null,
    categories: p.categories.map((c) => ({ name: c.category.name, slug: c.category.slug })),
    usages: p.usages,
    styleTags: p.styleTags,
    price: p.showPrice && p.price != null ? Number(p.price) : null,
    status: p.status,
    tilesPerBox: p.tilesPerBox,
    sqmPerBox: p.sqmPerBox,
    thumb: fileUrl(main?.thumbPath),
    image: fileUrl(main?.previewPath),
    textureUrl: fileUrl((tex ?? main)?.previewPath),
    hasTexture: !!tex,
    gallery: p.images.map((i) => ({ kind: i.kind, preview: fileUrl(i.previewPath), thumb: fileUrl(i.thumbPath), original: fileUrl(i.originalPath) })),
    isDemo: p.isDemo,
  };
}

export type ProductFilters = {
  q?: string;
  brand?: string;
  category?: string;
  usage?: string;
  size?: string;
  finish?: string;
  color?: string;
  status?: string;
  sort?: string;
};

export function buildWhere(f: ProductFilters, publicOnly = true): Prisma.ProductWhereInput {
  const where: Prisma.ProductWhereInput = {};
  const and: Prisma.ProductWhereInput[] = [];
  if (publicOnly) and.push({ published: true, brand: { contracted: true } });
  if (f.q) {
    const q = f.q.trim();
    and.push({
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { nameEn: { contains: q, mode: "insensitive" } },
        { sku: { contains: q, mode: "insensitive" } },
        { refCode: { contains: q, mode: "insensitive" } },
        { brand: { name: { contains: q, mode: "insensitive" } } },
      ],
    });
  }
  if (f.brand) and.push({ brand: { slug: f.brand } });
  if (f.category) and.push({ categories: { some: { category: { slug: f.category } } } });
  if (f.usage) and.push({ usages: { has: f.usage } });
  if (f.size) and.push({ size: { label: f.size } });
  if (f.finish) and.push({ finish: { name: f.finish } });
  if (f.color) and.push({ color: { name: f.color } });
  if (f.status) and.push({ status: f.status as never });
  if (and.length) where.AND = and;
  return where;
}

export function orderBy(sort?: string): Prisma.ProductOrderByWithRelationInput[] {
  switch (sort) {
    case "popular":
      return [{ views: "desc" }];
    case "tried":
      return [{ tries: "desc" }];
    case "price_asc":
      return [{ price: { sort: "asc", nulls: "last" } }];
    case "price_desc":
      return [{ price: { sort: "desc", nulls: "last" } }];
    default:
      return [{ createdAt: "desc" }];
  }
}

export async function listProducts(f: ProductFilters, take = 60, skip = 0) {
  const where = buildWhere(f);
  const [rows, total] = await Promise.all([
    prisma.product.findMany({ where, include: productInclude, orderBy: orderBy(f.sort), take, skip }),
    prisma.product.count({ where }),
  ]);
  return { items: rows.map(toDTO), total };
}

/** الأصناف المتاحة للمحاكاة (لها صورة) */
export async function listForVisualizer(usage?: string) {
  const rows = await prisma.product.findMany({
    where: { ...buildWhere(usage ? { usage } : {}), images: { some: {} } },
    include: productInclude,
    orderBy: [{ featured: "desc" }, { tries: "desc" }],
    take: 300,
  });
  return rows.map(toDTO);
}

export async function filterOptions() {
  const [brands, categories, sizes, finishes, colors] = await Promise.all([
    prisma.brand.findMany({ where: { contracted: true }, orderBy: { sortOrder: "asc" } }),
    prisma.category.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.tileSize.findMany({ orderBy: [{ widthCm: "asc" }, { lengthCm: "asc" }] }),
    prisma.finish.findMany(),
    prisma.color.findMany(),
  ]);
  return { brands, categories, sizes, finishes, colors };
}
