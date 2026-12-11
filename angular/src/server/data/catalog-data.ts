import { asc } from 'drizzle-orm'
import { db } from '../db'
import { products, variants } from '../db/schema'
import type { Category, Product, Variant } from '../../domain/products'

export async function getProducts(): Promise<Product[]> {
  const [productRows, variantRows] = await Promise.all([
    db.select().from(products).orderBy(asc(products.id)),
    db.select().from(variants).orderBy(asc(variants.id)),
  ])

  const variantsByProduct = new Map<number, Variant[]>()
  for (const v of variantRows) {
    const list = variantsByProduct.get(v.productId) ?? []
    list.push({ id: v.id, label: v.label, swatch: v.swatch, price: Number(v.price), stock: v.stock })
    variantsByProduct.set(v.productId, list)
  }

  return productRows.map((p) => ({
    id: p.id,
    code: p.code,
    name: p.name,
    brand: p.brand,
    category: p.category as Category,
    image: p.image,
    variantType: p.variantType,
    discount: p.discount,
    rating: Number(p.rating),
    reviews: p.reviews,
    delivery: p.delivery,
    packSize: p.packSize,
    boxSize: p.boxSize,
    variants: variantsByProduct.get(p.id) ?? [],
  }))
}
