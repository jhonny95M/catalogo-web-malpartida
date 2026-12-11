'use client'

import Image from 'next/image'
import { Fragment, useMemo, useState } from 'react'
import { AlertTriangle, Boxes, PackageOpen, PackagePlus, Pencil, Plus, Search, TrendingUp } from 'lucide-react'
import { cn } from '@/lib/utils'
import { CATEGORIES, formatPrice, getStockStatus, type Category, type Product } from '@/lib/products'
import { PageHeader } from '@/components/page-header'
import { StockBadge } from '@/components/catalog/stock-badge'
import { normalize } from '@/components/catalog/catalog'
import { ProductFormModal } from './product-form-modal'
import { StockEntryModal } from './stock-entry-modal'

type ModalState = { type: 'create' } | { type: 'edit'; product: Product } | { type: 'entry'; variantId?: number } | null

function equivalent(stock: number, size: number) {
  if (size <= 1) return '—'
  const whole = Math.floor(stock / size)
  const rest = stock % size
  return rest ? `${whole} + ${rest} u.` : String(whole)
}

export function InventoryView({ products }: { products: Product[] }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<Category | 'Todos'>('Todos')
  const [onlyLow, setOnlyLow] = useState(false)
  const [modal, setModal] = useState<ModalState>(null)

  const stats = useMemo(() => {
    const all = products.flatMap((p) => p.variants)
    return {
      products: products.length,
      units: all.reduce((s, v) => s + v.stock, 0),
      low: all.filter((v) => getStockStatus(v.stock) !== 'in').length,
      value: all.reduce((s, v) => s + v.stock * v.price, 0),
    }
  }, [products])

  const filtered = useMemo(() => {
    const q = normalize(query.trim())
    return products
      .filter((p) => category === 'Todos' || p.category === category)
      .filter((p) => !q || normalize(`${p.code} ${p.name} ${p.brand} ${p.variants.map((v) => v.label).join(' ')}`).includes(q))
      .map((p) => ({ ...p, variants: onlyLow ? p.variants.filter((v) => getStockStatus(v.stock) !== 'in') : p.variants }))
      .filter((p) => p.variants.length > 0 || (!onlyLow && p.variants.length === 0))
  }, [products, query, category, onlyLow])

  return (
    <>
      <PageHeader
        eyebrow="Vista administrador"
        title="Inventario y stock"
        description="Stock base en unidades con su equivalente en paquetes y cajas. Registra productos y entradas de mercadería."
        actions={
          <>
            <button
              type="button"
              onClick={() => setModal({ type: 'entry' })}
              className="inline-flex h-10 items-center gap-2 rounded-lg border-2 border-foreground px-4 text-sm font-bold text-foreground hover:bg-foreground hover:text-background"
            >
              <PackagePlus className="size-4" aria-hidden="true" />
              Entrada de mercadería
            </button>
            <button
              type="button"
              onClick={() => setModal({ type: 'create' })}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground hover:brightness-110"
            >
              <Plus className="size-4" aria-hidden="true" />
              Nuevo producto
            </button>
          </>
        }
      />

      <main className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-5 lg:px-6">
        <section aria-label="Resumen" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: 'Productos', value: String(stats.products), icon: Boxes },
            { label: 'Unidades en stock', value: stats.units.toLocaleString('es-PE'), icon: PackageOpen },
            { label: 'Variantes por reponer', value: String(stats.low), icon: AlertTriangle, alert: stats.low > 0 },
            { label: 'Valor del inventario', value: formatPrice(stats.value), icon: TrendingUp },
          ].map((s) => (
            <div key={s.label} className="flex items-center gap-3 rounded-xl bg-card p-4">
              <span className={cn('grid size-10 shrink-0 place-items-center rounded-lg', s.alert ? 'bg-warning/30 text-warning-foreground' : 'bg-primary/10 text-primary')}>
                <s.icon className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs text-muted-foreground">{s.label}</p>
                <p className="truncate text-lg font-extrabold tabular-nums text-foreground">{s.value}</p>
              </div>
            </div>
          ))}
        </section>

        <section aria-label="Tabla de inventario" className="overflow-hidden rounded-xl bg-card">
          <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
            <div className="relative min-w-56 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <label htmlFor="inv-search" className="sr-only">
                Buscar en inventario
              </label>
              <input
                id="inv-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar código, nombre, marca o atributo…"
                className="h-10 w-full rounded-lg border border-border bg-card pl-9 pr-3 text-sm outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
              />
            </div>
            <label htmlFor="inv-cat" className="sr-only">
              Categoría
            </label>
            <select
              id="inv-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value as Category | 'Todos')}
              className="h-10 rounded-lg border border-border bg-card px-3 text-sm outline-none focus-visible:border-primary"
            >
              <option value="Todos">Todas las categorías</option>
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <label className="flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-border px-3 text-sm">
              <input type="checkbox" checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} className="size-4 accent-primary" />
              Solo por reponer
            </label>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-sm [&_td]:whitespace-nowrap [&_th]:whitespace-nowrap">
              <thead className="bg-secondary text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-2.5">Código</th>
                  <th scope="col" className="px-4 py-2.5">Nombre</th>
                  <th scope="col" className="px-4 py-2.5">Atributo</th>
                  <th scope="col" className="px-4 py-2.5 text-right">Precio u.</th>
                  <th scope="col" className="px-4 py-2.5 text-right">Stock base (u.)</th>
                  <th scope="col" className="px-4 py-2.5 text-right">Paquetes</th>
                  <th scope="col" className="px-4 py-2.5 text-right">Cajas</th>
                  <th scope="col" className="px-4 py-2.5">Estado</th>
                  <th scope="col" className="px-4 py-2.5 text-right">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={9} className="px-4 py-12 text-center text-muted-foreground">
                      No hay productos que coincidan.
                    </td>
                  </tr>
                )}
                {filtered.map((product) => (
                  <Fragment key={product.id}>
                    {product.variants.map((variant, i) => (
                      <tr key={variant.id} className={cn('hover:bg-secondary/60', i === 0 ? 'border-t border-border' : '')}>
                        {i === 0 && (
                          <>
                            <td rowSpan={product.variants.length} className="px-4 py-3 align-top font-mono text-xs text-muted-foreground">
                              {product.code}
                            </td>
                            <td rowSpan={product.variants.length} className="px-4 py-3 align-top [white-space:normal]">
                              <div className="flex items-center gap-3">
                                <div className="relative size-10 shrink-0 overflow-hidden rounded-md border border-border">
                                  <Image src={product.image || '/placeholder.svg'} alt="" fill sizes="40px" className="object-cover" />
                                </div>
                                <div className="min-w-0">
                                  <p className="font-bold text-foreground">{product.name}</p>
                                  <p className="text-xs text-muted-foreground">
                                    {product.brand} · {product.category} · Paq. x{product.packSize} · Caja x{product.boxSize}
                                  </p>
                                </div>
                              </div>
                            </td>
                          </>
                        )}
                        <td className="px-4 py-2.5">
                          <span className="inline-flex items-center gap-1.5">
                            {variant.swatch && <span className="size-3 rounded-full border border-black/15" style={{ backgroundColor: variant.swatch }} aria-hidden="true" />}
                            <span className="text-xs text-muted-foreground">{product.variantType}:</span>
                            {variant.label}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{formatPrice(variant.price)}</td>
                        <td className="px-4 py-2.5 text-right font-bold tabular-nums">{variant.stock.toLocaleString('es-PE')}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-muted-foreground">{equivalent(variant.stock, product.packSize)}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-muted-foreground">{equivalent(variant.stock, product.boxSize)}</td>
                        <td className="px-4 py-2.5">
                          <StockBadge status={getStockStatus(variant.stock)} />
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setModal({ type: 'entry', variantId: variant.id })}
                              className="grid size-8 place-items-center rounded-md text-primary hover:bg-primary/10"
                              aria-label={`Registrar entrada de ${product.name} ${variant.label}`}
                              title="Registrar entrada"
                            >
                              <PackagePlus className="size-4" />
                            </button>
                            {i === 0 && (
                              <button
                                type="button"
                                onClick={() => setModal({ type: 'edit', product: products.find((p) => p.id === product.id)! })}
                                className="grid size-8 place-items-center rounded-md text-foreground hover:bg-muted"
                                aria-label={`Editar ${product.name}`}
                                title="Editar producto"
                              >
                                <Pencil className="size-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {modal?.type === 'create' && <ProductFormModal onClose={() => setModal(null)} />}
      {modal?.type === 'edit' && <ProductFormModal product={modal.product} onClose={() => setModal(null)} />}
      {modal?.type === 'entry' && <StockEntryModal products={products} defaultVariantId={modal.variantId} onClose={() => setModal(null)} />}
    </>
  )
}
