import type { Metadata } from 'next'
import { RouteView } from '@/components/route/route-view'
import { getProducts } from '@/lib/catalog-data'
import { getActiveRoute } from '@/lib/route-data'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Control de Ventas de Calle y Ruta — Inv. Malpartida' }

export default async function RoutePage() {
  const [products, activeRoute] = await Promise.all([getProducts(), getActiveRoute()])
  return <RouteView products={products} activeRoute={activeRoute} />
}
