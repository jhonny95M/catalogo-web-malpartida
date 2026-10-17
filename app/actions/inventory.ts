'use server'

import { revalidatePath } from 'next/cache'
import { and, eq, ne, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { products, stockEntries, variants } from '@/lib/db/schema'
import { CATEGORIES, SALE_UNITS, VARIANT_TYPES, unitFactor, type SaleUnit } from '@/lib/products'

export type ActionResult = { ok: true } | { ok: false; error: string }

export type VariantInput = {
  id?: number
  label: string
  swatch: string | null
  price: number
  initialStock: number
}

export type ProductInput = {
  code: string
  name: string
  brand: string
  category: string
  variantType: string
  image: string | null
  discount: number | null
  packSize: number
  boxSize: number
  variants: VariantInput[]
}

class InputError extends Error {}

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '')
const isInt = (n: unknown, min: number, max: number) => Number.isInteger(n) && (n as number) >= min && (n as number) <= max

function validateProduct(input: ProductInput) {
  const code = text(input?.code, 20).toUpperCase()
  const name = text(input?.name, 120)
  const brand = text(input?.brand, 60)
  if (!/^[A-Z0-9-]{2,20}$/.test(code)) throw new InputError('El código solo admite letras, números y guiones.')
  if (name.length < 2) throw new InputError('Ingresa el nombre del producto.')
  if (brand.length < 1) throw new InputError('Ingresa la marca.')
  if (!CATEGORIES.includes(input.category as never)) throw new InputError('Categoría no válida.')
  if (!VARIANT_TYPES.includes(input.variantType as never)) throw new InputError('Tipo de atributo no válido.')
  const image = input.image && /^\/products\/[a-z0-9-]+\.png$/.test(input.image) ? input.image : null
  const discount = input.discount == null ? null : input.discount
  if (discount !== null && !isInt(discount, 1, 90)) throw new InputError('El descuento debe estar entre 1% y 90%.')
  if (!isInt(input.packSize, 1, 10000) || !isInt(input.boxSize, 1, 100000)) {
    throw new InputError('Las equivalencias de paquete y caja deben ser números enteros positivos.')
  }
  if (input.boxSize > 1 && input.boxSize < input.packSize) throw new InputError('La caja debe contener al menos un paquete.')
  if (!Array.isArray(input.variants) || input.variants.length === 0 || input.variants.length > 20) {
    throw new InputError('Agrega entre 1 y 20 variantes.')
  }
  const cleanVariants = input.variants.map((v) => {
    const label = text(v.label, 40)
    if (!label) throw new InputError('Cada variante necesita un nombre (ej. color o medida).')
    const swatch = v.swatch && /^#[0-9a-f]{6}$/i.test(v.swatch) ? v.swatch : null
    if (typeof v.price !== 'number' || !Number.isFinite(v.price) || v.price <= 0 || v.price > 100000) {
      throw new InputError(`Precio no válido para "${label}".`)
    }
    if (!isInt(v.initialStock, 0, 1000000)) throw new InputError(`Stock inicial no válido para "${label}".`)
    if (v.id !== undefined && !isInt(v.id, 1, Number.MAX_SAFE_INTEGER)) throw new InputError('Variante no válida.')
    return { id: v.id, label, swatch, price: Math.round(v.price * 100) / 100, initialStock: v.initialStock }
  })
  return {
    product: { code, name, brand, category: input.category, variantType: input.variantType, image, discount, packSize: input.packSize, boxSize: input.boxSize },
    variants: cleanVariants,
  }
}

function fail(error: unknown, fallback: string): ActionResult {
  if (error instanceof InputError) return { ok: false, error: error.message }
  console.error(fallback, error)
  return { ok: false, error: fallback }
}

export async function createProduct(input: ProductInput): Promise<ActionResult> {
  try {
    const data = validateProduct(input)
    await db.transaction(async (tx) => {
      const taken = await tx.select({ id: products.id }).from(products).where(eq(products.code, data.product.code)).limit(1)
      if (taken.length) throw new InputError(`El código ${data.product.code} ya existe.`)
      const [created] = await tx.insert(products).values(data.product).returning({ id: products.id })
      for (const v of data.variants) {
        const [variant] = await tx
          .insert(variants)
          .values({ productId: created.id, label: v.label, swatch: v.swatch, price: v.price.toFixed(2), stock: v.initialStock })
          .returning({ id: variants.id })
        if (v.initialStock > 0) {
          await tx.insert(stockEntries).values({ variantId: variant.id, unit: 'Unidad', quantity: v.initialStock, baseUnits: v.initialStock, note: 'Stock inicial' })
        }
      }
    })
    revalidatePath('/', 'layout')
    return { ok: true }
  } catch (error) {
    return fail(error, 'No se pudo registrar el producto.')
  }
}

export async function updateProduct(productId: number, input: ProductInput): Promise<ActionResult> {
  try {
    if (!isInt(productId, 1, Number.MAX_SAFE_INTEGER)) throw new InputError('Producto no válido.')
    const data = validateProduct(input)
    await db.transaction(async (tx) => {
      const taken = await tx
        .select({ id: products.id })
        .from(products)
        .where(and(eq(products.code, data.product.code), ne(products.id, productId)))
        .limit(1)
      if (taken.length) throw new InputError(`El código ${data.product.code} ya pertenece a otro producto.`)
      const updated = await tx.update(products).set(data.product).where(eq(products.id, productId)).returning({ id: products.id })
      if (!updated.length) throw new InputError('El producto ya no existe.')
      for (const v of data.variants) {
        if (v.id) {
          await tx
            .update(variants)
            .set({ label: v.label, swatch: v.swatch, price: v.price.toFixed(2) })
            .where(and(eq(variants.id, v.id), eq(variants.productId, productId)))
        } else {
          const [variant] = await tx
            .insert(variants)
            .values({ productId, label: v.label, swatch: v.swatch, price: v.price.toFixed(2), stock: v.initialStock })
            .returning({ id: variants.id })
          if (v.initialStock > 0) {
            await tx.insert(stockEntries).values({ variantId: variant.id, unit: 'Unidad', quantity: v.initialStock, baseUnits: v.initialStock, note: 'Stock inicial' })
          }
        }
      }
    })
    revalidatePath('/', 'layout')
    return { ok: true }
  } catch (error) {
    return fail(error, 'No se pudo actualizar el producto.')
  }
}

export async function addStockEntry(input: { variantId: number; unit: SaleUnit; quantity: number; note: string }): Promise<ActionResult> {
  try {
    if (!isInt(input?.variantId, 1, Number.MAX_SAFE_INTEGER)) throw new InputError('Selecciona un producto.')
    if (!SALE_UNITS.includes(input.unit)) throw new InputError('Unidad no válida.')
    if (!isInt(input.quantity, 1, 100000)) throw new InputError('La cantidad debe ser un entero mayor a 0.')
    const note = text(input.note, 140) || null

    await db.transaction(async (tx) => {
      const [row] = await tx
        .select({ packSize: products.packSize, boxSize: products.boxSize })
        .from(variants)
        .innerJoin(products, eq(variants.productId, products.id))
        .where(eq(variants.id, input.variantId))
        .limit(1)
      if (!row) throw new InputError('El producto ya no existe.')
      const factor = unitFactor(row, input.unit)
      if (input.unit !== 'Unidad' && factor <= 1) throw new InputError(`Este producto no maneja ${input.unit.toLowerCase()}s.`)
      const baseUnits = factor * input.quantity
      await tx.update(variants).set({ stock: sql`${variants.stock} + ${baseUnits}` }).where(eq(variants.id, input.variantId))
      await tx.insert(stockEntries).values({ variantId: input.variantId, unit: input.unit, quantity: input.quantity, baseUnits, note })
    })
    revalidatePath('/', 'layout')
    return { ok: true }
  } catch (error) {
    return fail(error, 'No se pudo registrar la entrada de mercadería.')
  }
}
