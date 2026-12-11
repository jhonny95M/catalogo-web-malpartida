import type { Metadata } from 'next'
import { PosView } from '@/components/pos/pos-view'
import { getProducts } from '@/lib/catalog-data'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'POS · Ventas mostrador — Inv. Malpartida' }

export default async function PosPage() {
  const products = await getProducts()
  return <PosView products={products} />
}
