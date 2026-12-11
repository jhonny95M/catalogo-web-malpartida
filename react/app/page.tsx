import { Catalog } from '@/components/catalog/catalog'
import { getProducts } from '@/lib/catalog-data'

export const dynamic = 'force-dynamic'

export default async function Page() {
  const products = await getProducts()
  return <Catalog products={products} />
}
