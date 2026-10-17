import Image from 'next/image'
import { BarChart3, Package } from 'lucide-react'
import { formatPrice } from '@/lib/products'
import type { TopProduct } from '@/lib/dashboard-data'
import { CategoryBadge } from './category-badge'

export function TopProductsTable({ products }: { products: TopProduct[] }) {
  return (
    <section aria-labelledby="top-products-title" className="rounded-2xl border border-border bg-card shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <h2 id="top-products-title" className="text-base font-semibold text-foreground">
            Top productos más vendidos
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">Ordenados por total recaudado en el periodo</p>
        </div>
      </header>

      {products.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-5 py-12 text-center">
          <BarChart3 className="size-8 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm font-medium text-foreground">Aún no hay ventas en este periodo</p>
          <p className="text-sm text-muted-foreground">Prueba con otro rango de fechas.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">
                <th scope="col" className="w-12 px-5 py-3">
                  #
                </th>
                <th scope="col" className="px-3 py-3">
                  Producto
                </th>
                <th scope="col" className="px-3 py-3">
                  Categoría
                </th>
                <th scope="col" className="px-3 py-3 text-right">
                  Unidades
                </th>
                <th scope="col" className="px-5 py-3 text-right">
                  Total recaudado
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {products.map((product, index) => (
                <tr key={product.id ?? product.name} className="transition hover:bg-muted/40">
                  <td className="px-5 py-3 font-semibold tabular-nums text-muted-foreground">{index + 1}</td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-3">
                      <span className="relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg border border-border bg-muted">
                        {product.image ? (
                          <Image src={product.image} alt="" fill sizes="40px" className="object-cover" />
                        ) : (
                          <Package className="size-4 text-muted-foreground" aria-hidden="true" />
                        )}
                      </span>
                      <span className="font-medium text-foreground">{product.name}</span>
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <CategoryBadge category={product.category} />
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums text-foreground">{product.units}</td>
                  <td className="px-5 py-3">
                    <div className="flex items-center justify-end gap-3">
                      <span
                        className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-muted md:block"
                        aria-hidden="true"
                      >
                        <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.round(product.share * 100)}%` }} />
                      </span>
                      <span className="font-semibold tabular-nums text-foreground">{formatPrice(product.revenue)}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
