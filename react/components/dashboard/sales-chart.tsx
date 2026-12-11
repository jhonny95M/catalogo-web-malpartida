'use client'

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatPrice } from '@/lib/products'
import type { SeriesPoint } from '@/lib/dashboard-data'

const AXIS_TICK = { fill: 'var(--muted-foreground)', fontSize: 12 }

function compactSoles(value: number) {
  return value >= 1000 ? `S/ ${(value / 1000).toFixed(1)}k` : `S/ ${value}`
}

export function SalesChart({ data }: { data: SeriesPoint[] }) {
  const summary = data.map((p) => `${p.label}: ${formatPrice(p.cash + p.yape)}`).join(', ')

  return (
    <div className="min-h-72 w-full flex-1" role="img" aria-label={`Gráfico de ventas. ${summary}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={AXIS_TICK} tickMargin={8} minTickGap={8} />
          <YAxis tickLine={false} axisLine={false} tick={AXIS_TICK} width={64} tickFormatter={compactSoles} />
          <Tooltip
            cursor={{ fill: 'var(--muted)', opacity: 0.6 }}
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null
              const cash = Number(payload.find((p) => p.dataKey === 'cash')?.value ?? 0)
              const yape = Number(payload.find((p) => p.dataKey === 'yape')?.value ?? 0)
              return (
                <div className="min-w-44 rounded-xl border border-border bg-popover p-3 text-xs text-popover-foreground shadow-lg">
                  <p className="mb-2 font-semibold capitalize">{label}</p>
                  <dl className="flex flex-col gap-1">
                    <div className="flex justify-between gap-4">
                      <dt className="flex items-center gap-1.5 text-muted-foreground">
                        <span className="size-2 rounded-sm bg-primary" aria-hidden="true" />
                        Efectivo
                      </dt>
                      <dd className="tabular-nums">{formatPrice(cash)}</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="flex items-center gap-1.5 text-muted-foreground">
                        <span className="size-2 rounded-sm bg-yape" aria-hidden="true" />
                        Yape
                      </dt>
                      <dd className="tabular-nums">{formatPrice(yape)}</dd>
                    </div>
                    <div className="mt-1 flex justify-between gap-4 border-t border-border pt-1.5 font-semibold">
                      <dt>Total</dt>
                      <dd className="tabular-nums">{formatPrice(cash + yape)}</dd>
                    </div>
                  </dl>
                </div>
              )
            }}
          />
          <Bar dataKey="cash" name="Efectivo" stackId="sales" fill="var(--primary)" maxBarSize={56} />
          <Bar dataKey="yape" name="Yape" stackId="sales" fill="var(--yape)" radius={[6, 6, 0, 0]} maxBarSize={56} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
