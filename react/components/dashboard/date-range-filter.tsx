import Link from 'next/link'
import { CalendarDays } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatRangeLabel, startOfMonth, todayInLima, type DateRange, type RangeKey } from '@/lib/date-range'

const OPTIONS: { key: RangeKey; label: string }[] = [
  { key: 'week', label: 'Esta Semana' },
  { key: 'month', label: 'Este Mes' },
  { key: 'custom', label: 'Personalizado' },
]

function hrefFor(key: RangeKey) {
  if (key !== 'custom') return `/dashboard?range=${key}`
  const today = todayInLima()
  return `/dashboard?range=custom&from=${startOfMonth(today)}&to=${today}`
}

export function DateRangeFilter({ range }: { range: DateRange }) {
  return (
    <section
      aria-label="Filtro de fechas"
      className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-4 shadow-sm md:flex-row md:items-center md:justify-between"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <nav aria-label="Periodo" className="inline-flex w-full rounded-xl bg-muted p-1 sm:w-auto">
          {OPTIONS.map((option) => {
            const active = option.key === range.key
            return (
              <Link
                key={option.key}
                href={hrefFor(option.key)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex-1 whitespace-nowrap rounded-lg px-4 py-2 text-center text-sm font-semibold transition sm:flex-none',
                  active ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {option.label}
              </Link>
            )
          })}
        </nav>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <CalendarDays className="size-4" aria-hidden="true" />
          <span className="font-medium text-foreground">{formatRangeLabel(range.from, range.to)}</span>
        </p>
      </div>

      {range.key === 'custom' && (
        <form action="/dashboard" method="get" className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="range" value="custom" />
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Desde
            <input
              type="date"
              name="from"
              defaultValue={range.from}
              max={range.to}
              className="h-10 rounded-lg border border-input bg-background px-3 text-sm text-foreground"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Hasta
            <input
              type="date"
              name="to"
              defaultValue={range.to}
              className="h-10 rounded-lg border border-input bg-background px-3 text-sm text-foreground"
            />
          </label>
          <button
            type="submit"
            className="h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90"
          >
            Aplicar
          </button>
        </form>
      )}
    </section>
  )
}
