'use server'

import { revalidatePath } from 'next/cache'
import { eq, inArray, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { products, saleItems, sales, variants } from '@/lib/db/schema'
import { roundMoney } from '@/lib/cart'
import { SALE_UNITS, unitFactor, unitLabel, type SaleUnit } from '@/lib/products'

export type PaymentMethod = 'Efectivo' | 'Yape/Plin'

export type SaleInput = {
  lines: { variantId: number; unit: SaleUnit; quantity: number }[]
  paymentMethod: PaymentMethod
  customerName: string
  customerDoc: string
}

export type SaleTicket = {
  id: number
  createdAt: string
  customerName: string | null
  customerDoc: string | null
  paymentMethod: PaymentMethod
  total: number
  items: { productName: string; variantLabel: string; unit: string; quantity: number; unitPrice: number; subtotal: number }[]
}

export type SaleResult = { ok: true; ticket: SaleTicket } | { ok: false; error: string }

class SaleError extends Error {}

const PAYMENT_METHODS: PaymentMethod[] = ['Efectivo', 'Yape/Plin']

export async function registerSale(input: SaleInput): Promise<SaleResult> {
  if (!Array.isArray(input?.lines) || input.lines.length === 0) return { ok: false, error: 'Agrega al menos un producto.' }
  if (input.lines.length > 60) return { ok: false, error: 'Demasiados ítems en una sola venta.' }
  if (!PAYMENT_METHODS.includes(input.paymentMethod)) return { ok: false, error: 'Medio de pago no válido.' }

  const customerName = typeof input.customerName === 'string' ? input.customerName.trim().slice(0, 80) : ''
  const customerDoc = typeof input.customerDoc === 'string' ? input.customerDoc.trim() : ''
  if (customerDoc && !/^(\d{8}|\d{11})$/.test(customerDoc)) {
    return { ok: false, error: 'El DNI debe tener 8 dígitos o el RUC 11 dígitos.' }
  }

  const merged = new Map<string, { variantId: number; unit: SaleUnit; quantity: number }>()
  for (const line of input.lines) {
    if (!Number.isInteger(line.variantId) || line.variantId <= 0) return { ok: false, error: 'Producto no válido.' }
    if (!SALE_UNITS.includes(line.unit)) return { ok: false, error: 'Unidad de venta no válida.' }
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 1000) {
      return { ok: false, error: 'Las cantidades deben ser enteros entre 1 y 1000.' }
    }
    const key = `${line.variantId}:${line.unit}`
    const prev = merged.get(key)
    merged.set(key, { ...line, quantity: (prev?.quantity ?? 0) + line.quantity })
  }
  const lines = [...merged.values()]

  try {
    const ticket = await db.transaction(async (tx) => {
      const ids = [...new Set(lines.map((l) => l.variantId))]
      const rows = await tx
        .select({
          id: variants.id,
          label: variants.label,
          price: variants.price,
          stock: variants.stock,
          productName: products.name,
          packSize: products.packSize,
          boxSize: products.boxSize,
        })
        .from(variants)
        .innerJoin(products, eq(variants.productId, products.id))
        .where(inArray(variants.id, ids))
        .for('update')

      if (rows.length !== ids.length) throw new SaleError('Algún producto ya no está disponible.')
      const byId = new Map(rows.map((r) => [r.id, r]))

      const needed = new Map<number, number>()
      const items = lines.map((line) => {
        const row = byId.get(line.variantId)!
        const factor = unitFactor(row, line.unit)
        if (line.unit !== 'Unidad' && factor <= 1) throw new SaleError(`${row.productName} no se vende por ${line.unit.toLowerCase()}.`)
        const unitPrice = roundMoney(Number(row.price) * factor)
        const baseUnits = factor * line.quantity
        needed.set(row.id, (needed.get(row.id) ?? 0) + baseUnits)
        return {
          variantId: row.id,
          productName: row.productName,
          variantLabel: row.label,
          unit: unitLabel(row, line.unit),
          quantity: line.quantity,
          baseUnits,
          unitPrice,
          subtotal: roundMoney(unitPrice * line.quantity),
        }
      })

      for (const [id, units] of needed) {
        const row = byId.get(id)!
        if (units > row.stock) {
          throw new SaleError(`Stock insuficiente: ${row.productName} (${row.label}). Disponible: ${row.stock} u.`)
        }
      }
      for (const [id, units] of needed) {
        await tx.update(variants).set({ stock: sql`${variants.stock} - ${units}` }).where(eq(variants.id, id))
      }

      const total = roundMoney(items.reduce((sum, i) => sum + i.subtotal, 0))
      const [sale] = await tx
        .insert(sales)
        .values({
          customerName: customerName || null,
          customerDoc: customerDoc || null,
          paymentMethod: input.paymentMethod,
          total: total.toFixed(2),
        })
        .returning({ id: sales.id, createdAt: sales.createdAt })

      await tx.insert(saleItems).values(
        items.map((i) => ({
          saleId: sale.id,
          variantId: i.variantId,
          productName: i.productName,
          variantLabel: i.variantLabel,
          unit: i.unit,
          quantity: i.quantity,
          baseUnits: i.baseUnits,
          unitPrice: i.unitPrice.toFixed(2),
          subtotal: i.subtotal.toFixed(2),
        })),
      )

      return {
        id: sale.id,
        createdAt: sale.createdAt.toISOString(),
        customerName: customerName || null,
        customerDoc: customerDoc || null,
        paymentMethod: input.paymentMethod,
        total,
        items: items.map(({ productName, variantLabel, unit, quantity, unitPrice, subtotal }) => ({
          productName,
          variantLabel,
          unit,
          quantity,
          unitPrice,
          subtotal,
        })),
      } satisfies SaleTicket
    })

    revalidatePath('/', 'layout')
    return { ok: true, ticket }
  } catch (error) {
    if (error instanceof SaleError) return { ok: false, error: error.message }
    console.error('registerSale failed', error)
    return { ok: false, error: 'No se pudo registrar la venta. Inténtalo nuevamente.' }
  }
}
