'use server'

import { revalidatePath } from 'next/cache'
import { and, eq, inArray, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { products, routeItems, routes, saleItems, sales, variants } from '@/lib/db/schema'
import { roundMoney } from '@/lib/cart'
import type { PaymentMethod } from './sales'

type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string }

class RouteError extends Error {}

const PAYMENT_METHODS: PaymentMethod[] = ['Efectivo', 'Yape/Plin']
const MAX_QTY = 5000

export async function dispatchRoute(input: {
  name: string
  lines: { variantId: number; quantity: number }[]
}): Promise<ActionResult<{ routeId: number }>> {
  const name = typeof input?.name === 'string' ? input.name.trim().slice(0, 60) : ''
  if (!Array.isArray(input?.lines) || input.lines.length === 0) return { ok: false, error: 'Agrega al menos un producto.' }
  if (input.lines.length > 200) return { ok: false, error: 'Demasiados productos en una sola ruta.' }

  const merged = new Map<number, number>()
  for (const line of input.lines) {
    if (!Number.isInteger(line.variantId) || line.variantId <= 0) return { ok: false, error: 'Producto no válido.' }
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > MAX_QTY) {
      return { ok: false, error: 'Las cantidades deben ser enteros positivos.' }
    }
    merged.set(line.variantId, (merged.get(line.variantId) ?? 0) + line.quantity)
  }

  try {
    const routeId = await db.transaction(async (tx) => {
      const [active] = await tx.select({ id: routes.id }).from(routes).where(eq(routes.status, 'active')).limit(1).for('update')
      if (active) throw new RouteError('Ya hay una ruta activa. Ciérrala antes de iniciar otra.')

      const ids = [...merged.keys()]
      const rows = await tx
        .select({
          id: variants.id,
          label: variants.label,
          price: variants.price,
          stock: variants.stock,
          productName: products.name,
        })
        .from(variants)
        .innerJoin(products, eq(variants.productId, products.id))
        .where(inArray(variants.id, ids))
        .for('update')

      if (rows.length !== ids.length) throw new RouteError('Algún producto ya no está disponible.')

      for (const row of rows) {
        const qty = merged.get(row.id)!
        if (qty > row.stock) throw new RouteError(`Stock insuficiente: ${row.productName} (${row.label}). Disponible: ${row.stock} u.`)
      }

      const [route] = await tx
        .insert(routes)
        .values({ name: name || `Ruta ${new Date().toLocaleDateString('es-PE', { timeZone: 'America/Lima' })}` })
        .returning({ id: routes.id })

      for (const row of rows) {
        await tx.update(variants).set({ stock: sql`${variants.stock} - ${merged.get(row.id)!}` }).where(eq(variants.id, row.id))
      }

      await tx.insert(routeItems).values(
        rows.map((row) => ({
          routeId: route.id,
          variantId: row.id,
          productName: row.productName,
          variantLabel: row.label,
          unitPrice: row.price,
          quantityOut: merged.get(row.id)!,
        })),
      )

      return route.id
    })

    revalidatePath('/', 'layout')
    return { ok: true, data: { routeId } }
  } catch (error) {
    if (error instanceof RouteError) return { ok: false, error: error.message }
    console.error('dispatchRoute failed', error)
    return { ok: false, error: 'No se pudo registrar la salida. Inténtalo nuevamente.' }
  }
}

export type RoutePaymentMethod = PaymentMethod | 'Mixto'

export type RouteClosing = {
  routeId: number
  saleId: number | null
  total: number
  systemTotal: number
  cashAmount: number
  yapeAmount: number
  unitsSold: number
  unitsReturned: number
  paymentMethod: RoutePaymentMethod
}

const MAX_AMOUNT = 1_000_000

function isMoney(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_AMOUNT
}

export async function closeRoute(input: {
  routeId: number
  collectedTotal: number
  cashAmount: number
  yapeAmount: number
  returns: { itemId: number; returned: number }[]
}): Promise<ActionResult<RouteClosing>> {
  if (!Number.isInteger(input?.routeId) || input.routeId <= 0) return { ok: false, error: 'Ruta no válida.' }
  if (!isMoney(input.collectedTotal) || !isMoney(input.cashAmount) || !isMoney(input.yapeAmount)) {
    return { ok: false, error: 'Los montos deben ser números válidos de 0 o más.' }
  }
  const collected = roundMoney(input.collectedTotal)
  const cash = roundMoney(input.cashAmount)
  const yape = roundMoney(input.yapeAmount)
  if (Math.round((cash + yape) * 100) !== Math.round(collected * 100)) {
    return { ok: false, error: 'Efectivo + Yape debe ser igual al Total Real Cobrado.' }
  }
  const paymentMethod: RoutePaymentMethod = cash > 0 && yape > 0 ? 'Mixto' : yape > 0 ? 'Yape/Plin' : 'Efectivo'
  if (!Array.isArray(input.returns)) return { ok: false, error: 'Datos de retorno no válidos.' }

  const returned = new Map<number, number>()
  for (const r of input.returns) {
    if (!Number.isInteger(r.itemId) || !Number.isInteger(r.returned) || r.returned < 0) {
      return { ok: false, error: 'Las cantidades de retorno deben ser enteros de 0 o más.' }
    }
    returned.set(r.itemId, r.returned)
  }

  try {
    const result = await db.transaction(async (tx) => {
      const [route] = await tx
        .select()
        .from(routes)
        .where(and(eq(routes.id, input.routeId), eq(routes.status, 'active')))
        .for('update')
      if (!route) throw new RouteError('Esta ruta ya fue cerrada o no existe.')

      const items = await tx.select().from(routeItems).where(eq(routeItems.routeId, route.id))

      let unitsSold = 0
      let unitsReturned = 0
      const soldItems: { variantId: number; productName: string; variantLabel: string; sold: number; unitPrice: number; subtotal: number }[] = []

      for (const item of items) {
        const back = returned.get(item.id) ?? 0
        if (back > item.quantityOut) {
          throw new RouteError(`${item.productName} (${item.variantLabel}): no pueden regresar más de ${item.quantityOut} u.`)
        }
        const sold = item.quantityOut - back
        unitsSold += sold
        unitsReturned += back

        await tx.update(routeItems).set({ quantityReturned: back }).where(eq(routeItems.id, item.id))
        if (back > 0) {
          await tx.update(variants).set({ stock: sql`${variants.stock} + ${back}` }).where(eq(variants.id, item.variantId))
        }
        if (sold > 0) {
          const unitPrice = Number(item.unitPrice)
          soldItems.push({
            variantId: item.variantId,
            productName: item.productName,
            variantLabel: item.variantLabel,
            sold,
            unitPrice,
            subtotal: roundMoney(unitPrice * sold),
          })
        }
      }

      const systemTotal = roundMoney(soldItems.reduce((sum, i) => sum + i.subtotal, 0))
      if (soldItems.length === 0 && collected > 0) {
        throw new RouteError('No hay unidades vendidas: el total cobrado debe ser S/ 0.00.')
      }
      let saleId: number | null = null

      if (soldItems.length > 0) {
        const [sale] = await tx
          .insert(sales)
          .values({ customerName: route.name, paymentMethod, total: collected.toFixed(2) })
          .returning({ id: sales.id })
        saleId = sale.id

        await tx.insert(saleItems).values(
          soldItems.map((i) => ({
            saleId: sale.id,
            variantId: i.variantId,
            productName: i.productName,
            variantLabel: i.variantLabel,
            unit: 'Unidad',
            quantity: i.sold,
            baseUnits: i.sold,
            unitPrice: i.unitPrice.toFixed(2),
            subtotal: i.subtotal.toFixed(2),
          })),
        )
      }

      await tx
        .update(routes)
        .set({
          status: 'closed',
          paymentMethod,
          saleId,
          total: collected.toFixed(2),
          systemTotal: systemTotal.toFixed(2),
          cashAmount: cash.toFixed(2),
          yapeAmount: yape.toFixed(2),
          closedAt: new Date(),
        })
        .where(eq(routes.id, route.id))

      return {
        routeId: route.id,
        saleId,
        total: collected,
        systemTotal,
        cashAmount: cash,
        yapeAmount: yape,
        unitsSold,
        unitsReturned,
        paymentMethod,
      }
    })

    revalidatePath('/', 'layout')
    return { ok: true, data: result }
  } catch (error) {
    if (error instanceof RouteError) return { ok: false, error: error.message }
    console.error('closeRoute failed', error)
    return { ok: false, error: 'No se pudo cerrar la ruta. Inténtalo nuevamente.' }
  }
}
