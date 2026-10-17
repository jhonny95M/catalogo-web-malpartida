import { cn } from '@/lib/utils'
import { formatPrice } from '@/lib/products'
import type { Bucket } from '@/lib/date-range'
import type { SeriesPoint } from '@/lib/dashboard-data'
import { SalesChart } from './sales-chart'

const TITLES: Record<Bucket, string> = {
  day: 'Ventas por día',
  week: 'Ventas por semana',
  month: 'Ventas por mes',
}

export function SalesChartCard({
  series,
  bucket,
  total,
  className,
}: {
  series: SeriesPoint[]
  bucket: Bucket
  total: number
  className?: string
}) {
  const best = series.reduce<SeriesPoint | null>(
    (top, point) => (point.cash + point.yape > (top ? top.cash + top.yape : 0) ? point : top),
    null,
  )

  return (
    <section
      aria-labelledby="sales-chart-title"
      className={cn('flex flex-col gap-5 rounded-2xl border border-border bg-card p-5 shadow-sm', className)}
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="sales-chart-title" className="text-base font-semibold text-foreground">
            {TITLES[bucket]}
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {formatPrice(total)} en el periodo
            {best && (
              <>
                {' · mejor: '}
                <span className="font-medium capitalize text-foreground">{best.label}</span>
              </>
            )}
          </p>
        </div>
        <ul className="flex items-center gap-4 text-xs text-muted-foreground" aria-label="Leyenda">
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-primary" aria-hidden="true" />
            Efectivo
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-yape" aria-hidden="true" />
            Yape
          </li>
        </ul>
      </header>
      <SalesChart data={series} />
    </section>
  )
}
