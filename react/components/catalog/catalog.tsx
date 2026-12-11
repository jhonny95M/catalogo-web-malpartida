'use client'

import { useMemo, useState } from 'react'
import { PackageSearch } from 'lucide-react'
import { cn } from '@/lib/utils'
import { cartTotals, maxQuantity, resolveLines } from '@/lib/cart'
import { useCart } from '@/lib/cart-context'
import type { Category, Product } from '@/lib/products'
import { CatalogHeader } from './catalog-header'
import { CategoryTiles } from './category-tiles'
import { FilterSidebar } from './filter-sidebar'
import { ProductCard } from './product-card'
import { PromoBanner } from './promo-banner'
import { WhatsAppOrderButton } from './whatsapp-order-button'

type SortOption = 'recomendados' | 'menor' | 'mayor'

export function normalize(text: string) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

function minPrice(variants: { price: number }[]) {
  return variants.length ? Math.min(...variants.map((v) => v.price)) : 0
}

export function Catalog({ products }: { products: Product[] }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<Category | 'Todos'>('Todos')
  const [onlyInStock, setOnlyInStock] = useState(false)
  const [onlyDeals, setOnlyDeals] = useState(false)
  const [sort, setSort] = useState<SortOption>('recomendados')
  const { lines, setQuantity } = useCart()

  const filtered = useMemo(() => {
    const q = normalize(query.trim())
    const list = products.filter(
      (p) =>
        p.variants.length > 0 &&
        (category === 'Todos' || p.category === category) &&
        (!onlyInStock || p.variants.some((v) => v.stock > 0)) &&
        (!onlyDeals || Boolean(p.discount)) &&
        (!q || normalize(`${p.name} ${p.brand} ${p.category} ${p.variants.map((v) => v.label).join(' ')}`).includes(q)),
    )
    if (sort === 'menor') return [...list].sort((a, b) => minPrice(a.variants) - minPrice(b.variants))
    if (sort === 'mayor') return [...list].sort((a, b) => minPrice(b.variants) - minPrice(a.variants))
    return list
  }, [products, query, category, onlyInStock, onlyDeals, sort])

  const resolved = resolveLines(lines, products)
  const { count, total } = cartTotals(resolved)

  const quantityFor = (variantId: number) =>
    lines.find((l) => l.variantId === variantId && l.unit === 'Unidad')?.quantity ?? 0
  const maxFor = (variantId: number) => maxQuantity(lines, products, variantId, 'Unidad')

  function changeQuantity(variantId: number, delta: number) {
    const next = Math.min(maxFor(variantId), Math.max(0, quantityFor(variantId) + delta))
    setQuantity(variantId, 'Unidad', next)
  }

  return (
    <>
      <CatalogHeader query={query} onQueryChange={setQuery} cartCount={count} />

      <main className="mx-auto max-w-7xl px-4 pb-36 pt-4 lg:pb-32">
        <PromoBanner />

        <div className="mt-4 rounded-xl bg-card px-4 py-4">
          <CategoryTiles category={category} onCategoryChange={setCategory} />
        </div>

        <div className="mt-4 flex gap-4">
          <FilterSidebar
            category={category}
            onCategoryChange={setCategory}
            onlyInStock={onlyInStock}
            onOnlyInStockChange={setOnlyInStock}
            onlyDeals={onlyDeals}
            onOnlyDealsChange={setOnlyDeals}
            total={filtered.length}
          />

          <div className="min-w-0 flex-1">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-card px-4 py-3">
              <label className="flex flex-col text-xs text-muted-foreground">
                Ordenar por:
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as SortOption)}
                  className="mt-0.5 cursor-pointer bg-transparent pr-2 text-sm font-semibold text-foreground outline-none"
                >
                  <option value="recomendados">Recomendados</option>
                  <option value="menor">Precio: menor a mayor</option>
                  <option value="mayor">Precio: mayor a menor</option>
                </select>
              </label>

              <div className="flex gap-2 lg:hidden">
                {[
                  { label: 'Con stock', active: onlyInStock, toggle: () => setOnlyInStock((v) => !v) },
                  { label: 'Ofertas', active: onlyDeals, toggle: () => setOnlyDeals((v) => !v) },
                ].map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={chip.toggle}
                    aria-pressed={chip.active}
                    className={cn(
                      'rounded-full border px-3 py-1 text-xs font-medium',
                      chip.active ? 'border-primary bg-primary/10 text-primary' : 'border-border text-foreground',
                    )}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              <p className="w-full text-xs text-muted-foreground sm:w-auto lg:hidden" aria-live="polite">
                {filtered.length} {filtered.length === 1 ? 'resultado' : 'resultados'}
              </p>
            </div>

            {filtered.length > 0 ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
                {filtered.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    quantityFor={quantityFor}
                    maxFor={maxFor}
                    onChangeQuantity={changeQuantity}
                  />
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2 rounded-xl bg-card py-16 text-center">
                <PackageSearch className="size-10 text-muted-foreground" aria-hidden="true" />
                <p className="font-semibold text-foreground">No encontramos productos</p>
                <p className="text-sm text-muted-foreground">Prueba con otra palabra o categoría.</p>
              </div>
            )}
          </div>
        </div>
      </main>

      <WhatsAppOrderButton lines={resolved} count={count} total={total} />
    </>
  )
}
