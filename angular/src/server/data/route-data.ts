import { asc, desc, eq } from 'drizzle-orm'
import { db } from '../db'
import { routeItems, routes } from '../db/schema'

export type ActiveRouteItem = {
  id: number
  variantId: number
  productName: string
  variantLabel: string
  unitPrice: number
  quantityOut: number
}

export type ActiveRoute = {
  id: number
  name: string
  createdAt: string
  items: ActiveRouteItem[]
}

export async function getActiveRoute(): Promise<ActiveRoute | null> {
  const [route] = await db
    .select()
    .from(routes)
    .where(eq(routes.status, 'active'))
    .orderBy(desc(routes.createdAt))
    .limit(1)
  if (!route) return null

  const items = await db.select().from(routeItems).where(eq(routeItems.routeId, route.id)).orderBy(asc(routeItems.id))

  return {
    id: route.id,
    name: route.name,
    createdAt: route.createdAt.toISOString(),
    items: items.map((i) => ({
      id: i.id,
      variantId: i.variantId,
      productName: i.productName,
      variantLabel: i.variantLabel,
      unitPrice: Number(i.unitPrice),
      quantityOut: i.quantityOut,
    })),
  }
}
