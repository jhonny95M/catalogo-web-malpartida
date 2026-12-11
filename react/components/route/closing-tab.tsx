'use client'

import { useState } from 'react'
import { CheckCircle2, Sunrise } from 'lucide-react'
import { formatPrice } from '@/lib/products'
import type { ActiveRoute } from '@/lib/route-data'
import type { RouteClosing } from '@/app/actions/routes'
import { RouteClosingWithFlexPrice } from './route-closing-with-flex-price'

type Props = { activeRoute: ActiveRoute | null; onGoToDispatch: () => void }

export function ClosingTab({ activeRoute, onGoToDispatch }: Props) {
  const [closed, setClosed] = useState<RouteClosing | null>(null)

  if (closed) return <ClosedSummary result={closed} onNewRoute={onGoToDispatch} onDismiss={() => setClosed(null)} />

  if (!activeRoute) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
        <span className="grid size-16 place-items-center rounded-full bg-muted text-muted-foreground">
          <Sunrise className="size-8" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-xl font-bold text-foreground">No hay ruta activa</h2>
          <p className="mt-1 text-pretty text-muted-foreground">Registra la salida de almacén en la mañana para poder cerrarla aquí.</p>
        </div>
        <button
          type="button"
          onClick={onGoToDispatch}
          className="h-14 rounded-2xl bg-primary px-6 text-base font-bold text-primary-foreground active:scale-[0.98]"
        >
          Preparar salida
        </button>
      </div>
    )
  }

  return <RouteClosingWithFlexPrice key={activeRoute.id} route={activeRoute} onClosed={setClosed} />
}

function ClosedSummary({ result, onNewRoute, onDismiss }: { result: RouteClosing; onNewRoute: () => void; onDismiss: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5 px-6 py-12 text-center">
      <span className="grid size-16 place-items-center rounded-full bg-success/15 text-success">
        <CheckCircle2 className="size-9" aria-hidden="true" />
      </span>
      <div>
        <h2 className="text-2xl font-extrabold text-foreground">Ruta cerrada</h2>
        <p className="mt-1 text-muted-foreground">
          {result.saleId ? `Venta #${result.saleId} registrada` : 'No hubo ventas en esta ruta.'}
        </p>
      </div>
      <dl className="grid w-full max-w-sm grid-cols-3 gap-2">
        <div className="rounded-2xl bg-card p-3 ring-1 ring-border">
          <dt className="text-xs text-muted-foreground">Vendido</dt>
          <dd className="text-xl font-bold tabular-nums text-foreground">{result.unitsSold}</dd>
        </div>
        <div className="rounded-2xl bg-card p-3 ring-1 ring-border">
          <dt className="text-xs text-muted-foreground">Al almacén</dt>
          <dd className="text-xl font-bold tabular-nums text-foreground">{result.unitsReturned}</dd>
        </div>
        <div className="rounded-2xl bg-card p-3 ring-1 ring-border">
          <dt className="text-xs text-muted-foreground">Total</dt>
          <dd className="text-xl font-bold tabular-nums text-foreground">{formatPrice(result.total)}</dd>
        </div>
      </dl>
      {result.saleId && (
        <dl className="w-full max-w-sm divide-y divide-border rounded-2xl bg-card text-sm ring-1 ring-border">
          <div className="flex justify-between px-4 py-2.5">
            <dt className="text-muted-foreground">Efectivo</dt>
            <dd className="font-bold tabular-nums text-foreground">{formatPrice(result.cashAmount)}</dd>
          </div>
          <div className="flex justify-between px-4 py-2.5">
            <dt className="text-muted-foreground">Yape</dt>
            <dd className="font-bold tabular-nums text-foreground">{formatPrice(result.yapeAmount)}</dd>
          </div>
          <div className="flex justify-between px-4 py-2.5">
            <dt className="text-muted-foreground">Diferencia vs. sistema</dt>
            <dd className="font-bold tabular-nums text-foreground">
              {(() => {
                const diff = Math.round((result.total - result.systemTotal) * 100) / 100
                return diff === 0 ? formatPrice(0) : `${diff > 0 ? '+' : '-'}${formatPrice(Math.abs(diff))}`
              })()}
            </dd>
          </div>
        </dl>
      )}
      <button
        type="button"
        onClick={() => {
          onDismiss()
          onNewRoute()
        }}
        className="h-14 w-full max-w-sm rounded-2xl bg-primary text-base font-bold text-primary-foreground active:scale-[0.98]"
      >
        Preparar nueva salida
      </button>
    </div>
  )
}
