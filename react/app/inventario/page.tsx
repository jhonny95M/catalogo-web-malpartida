import type { Metadata } from 'next'
import { InventoryView } from '@/components/inventory/inventory-view'
import { getProducts } from '@/lib/catalog-data'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Inventario y stock — Inv. Malpartida' }

export default async function InventarioPage() {
  const products = await getProducts()
  return <InventoryView products={products} />
}
