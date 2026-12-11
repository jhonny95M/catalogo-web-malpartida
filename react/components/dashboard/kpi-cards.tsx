import Link from 'next/link'
import { AlertTriangle, ArrowDownRight, ArrowRight, ArrowUpRight, Receipt, TicketPercent, Wallet, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatPrice } from '@/lib/products'
import type { DashboardData } from '@/lib/dashboard-data'

function percent(part: number, total: number) {
  return total > 0 ? Math.round((part / total) * 100) : 0
}

function KpiCard({
  icon: Icon,
  title,
  iconClassName,
  children,
}: {
  icon: LucideIcon
  title: string
  iconClassName?: string
  children: React.ReactNode
}) {
  return (
    <article className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm">
      <header className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>
        <span className={cn('grid size-9 place-items-center rounded-xl bg-primary/10 text-primary', iconClassName)}>
          <Icon className="size-[18px]" aria-hidden="true" />
        </span>
      </header>
      {children}
    </article>
  )
}

function Delta({ current, previous }: { current: number; previous: number }) {
  if (previous <= 0) {
    return <span className="text-xs text-muted-foreground">Sin datos del periodo anterior</span>
  }
  const change = ((current - previous) / previous) * 100
  const up = change >= 0
  const Icon = up ? ArrowUpRight : ArrowDownRight
  return (
    <span className="flex items-center gap-1 text-xs text-muted-foreground">
      <span
        className={cn(
          'inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-semibold',
          up ? 'bg-success/10 text-success' : 'bg-sale/10 text-sale',
        )}
      >
        <Icon className="size-3.5" aria-hidden="true" />
        {Math.abs(change).toFixed(1)}%
      </span>
      vs. periodo anterior
    </span>
  )
}

export function KpiCards({ data }: { data: DashboardData }) {
  const { summary, discounts, lowStock } = data
  const cashPct = percent(summary.cash, summary.cash + summary.yape)
  const yapePct = summary.cash + summary.yape > 0 ? 100 - cashPct : 0
  const avgTicket = summary.tickets > 0 ? summary.total / summary.tickets : 0
  const alerts = lowStock.low + lowStock.out

  return (
    <section aria-label="Indicadores clave" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard icon={Wallet} title="Venta total">
        <div className="flex flex-col gap-1">
          <p className="text-3xl font-bold tracking-tight tabular-nums text-foreground">{formatPrice(summary.total)}</p>
          <Delta current={summary.total} previous={data.previousTotal} />
        </div>
        <div className="flex flex-col gap-2">
          <div
            className="flex h-2 overflow-hidden rounded-full bg-muted"
            role="img"
            aria-label={`${cashPct}% en efectivo y ${yapePct}% en Yape`}
          >
            <span className="bg-primary" style={{ width: `${cashPct}%` }} />
            <span className="bg-yape" style={{ width: `${yapePct}%` }} />
          </div>
          <dl className="flex justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-primary" aria-hidden="true" />
              <dt className="text-muted-foreground">Efectivo</dt>
              <dd className="font-semibold tabular-nums text-foreground">{cashPct}%</dd>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-yape" aria-hidden="true" />
              <dt className="text-muted-foreground">Yape</dt>
              <dd className="font-semibold tabular-nums text-foreground">{yapePct}%</dd>
            </div>
          </dl>
        </div>
      </KpiCard>

      <KpiCard icon={TicketPercent} title="Descuentos en ruta" iconClassName="bg-accent/10 text-accent">
        <div className="flex flex-col gap-1">
          <p className="text-3xl font-bold tracking-tight tabular-nums text-foreground">{formatPrice(discounts.total)}</p>
          <p className="text-xs text-muted-foreground">
            {discounts.routes === 1 ? '1 ruta cerrada con rebaja' : `${discounts.routes} rutas cerradas con rebaja`}
          </p>
        </div>
        <p className="mt-auto border-t border-border pt-3 text-xs text-muted-foreground">
          {percent(discounts.total, summary.total + discounts.total)}% sobre el precio de lista
          {discounts.surcharges > 0 && (
            <>
              {' · '}
              <span className="font-medium text-success">+{formatPrice(discounts.surcharges)} cobrado de más</span>
            </>
          )}
        </p>
      </KpiCard>

      <KpiCard
        icon={AlertTriangle}
        title="Productos con bajo stock"
        iconClassName={alerts > 0 ? 'bg-sale/10 text-sale' : undefined}
      >
        <div className="flex flex-col gap-1">
          <p className="text-3xl font-bold tracking-tight tabular-nums text-foreground">
            {alerts}
            <span className="ml-1.5 text-base font-medium text-muted-foreground">alertas</span>
          </p>
          <p className="text-xs text-muted-foreground">
            <span className="font-semibold text-sale">{lowStock.out} agotados</span>
            {' · '}
            {lowStock.low} con pocas unidades
          </p>
        </div>
        <Link
          href="/inventario"
          className="mt-auto flex items-center gap-1 border-t border-border pt-3 text-xs font-semibold text-primary hover:underline"
        >
          Reponer en inventario
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </KpiCard>

      <KpiCard icon={Receipt} title="Ticket promedio" iconClassName="bg-yape/10 text-yape">
        <div className="flex flex-col gap-1">
          <p className="text-3xl font-bold tracking-tight tabular-nums text-foreground">{formatPrice(avgTicket)}</p>
          <p className="text-xs text-muted-foreground">
            {summary.tickets === 1 ? '1 venta registrada' : `${summary.tickets} ventas registradas`}
          </p>
        </div>
        <p className="mt-auto border-t border-border pt-3 text-xs text-muted-foreground">Incluye POS, catálogo y cierres de ruta</p>
      </KpiCard>
    </section>
  )
}
