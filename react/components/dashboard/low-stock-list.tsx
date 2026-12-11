import Link from 'next/link'
import { PackageCheck } from 'lucide-react'
import { getStockStatus } from '@/lib/products'
import type { DashboardData } from '@/lib/dashboard-data'
import { StockBadge } from '@/components/catalog/stock-badge'

const VISIBLE = 7

export function LowStockList({ lowStock }: { lowStock: DashboardData['lowStock'] }) {
  const visible = lowStock.items.slice(0, VISIBLE)
  const hidden = lowStock.items.length - visible.length

  return (
    <section
      aria-labelledby="low-stock-title"
      className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm"
    >
      <header className="flex items-center justify-between gap-3">
        <div>
          <h2 id="low-stock-title" className="text-base font-semibold text-foreground">
            Alertas de stock
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">Variantes con 10 unidades o menos</p>
        </div>
        <Link href="/inventario" className="text-sm font-semibold text-primary hover:underline">
          Ver todo
        </Link>
      </header>

      {visible.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 py-8 text-center">
          <PackageCheck className="size-8 text-success" aria-hidden="true" />
          <p className="text-sm font-medium text-foreground">Todo el inventario está en buen nivel</p>
        </div>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {visible.map((item) => (
            <li key={item.variantId} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">{item.name}</p>
                <p className="truncate text-xs text-muted-foreground">{item.label}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="text-sm font-semibold tabular-nums text-foreground">{item.stock} u.</span>
                <StockBadge status={getStockStatus(item.stock)} />
              </div>
            </li>
          ))}
        </ul>
      )}

      {hidden > 0 && <p className="text-xs text-muted-foreground">+{hidden} variantes más con stock bajo</p>}
    </section>
  )
}
