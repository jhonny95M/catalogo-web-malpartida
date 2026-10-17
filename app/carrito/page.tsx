import type { Metadata } from 'next'
import { QuoteView } from '@/components/quote/quote-view'
import { getProducts } from '@/lib/catalog-data'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Cotizador y carrito — Inv. Malpartida' }

export default async function CarritoPage() {
  const products = await getProducts()
  return <QuoteView products={products} />
}
