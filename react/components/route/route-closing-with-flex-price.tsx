'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, Banknote, CheckCircle2, Loader2, RotateCcw, Smartphone } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatPrice } from '@/lib/products'
import { roundMoney } from '@/lib/cart'
import type { ActiveRoute } from '@/lib/route-data'
import { closeRoute, type RouteClosing } from '@/app/actions/routes'

type Props = { route: ActiveRoute; onClosed: (result: RouteClosing) => void }

function parseMoney(value: string) {
  const n = Number.parseFloat(value.replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? roundMoney(n) : 0
}

function toCents(n: number) {
  return Math.round(n * 100)
}

export function RouteClosingWithFlexPrice({ route, onClosed }: Props) {
  const router = useRouter()
  const [returned, setReturned] = useState<Record<number, number>>({})
  const [collectedInput, setCollectedInput] = useState<string | null>(null)
  const [cashInput, setCashInput] = useState<string | null>(null)
  const [yapeInput, setYapeInput] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const rows = route.items.map((item) => {
    const back = returned[item.id] ?? 0
    const sold = item.quantityOut - back
    return { ...item, back, sold, subtotal: roundMoney(sold * item.unitPrice) }
  })
  const totalOut = rows.reduce((s, r) => s + r.quantityOut, 0)
  const totalSold = rows.reduce((s, r) => s + r.sold, 0)
  const systemTotal = roundMoney(rows.reduce((s, r) => s + r.subtotal, 0))

  const collected = collectedInput === null ? systemTotal : parseMoney(collectedInput)
  const yape = parseMoney(yapeInput)
  const cash = cashInput === null ? roundMoney(Math.max(collected - yape, 0)) : parseMoney(cashInput)

  const difference = roundMoney(collected - systemTotal)
  const paymentGap = roundMoney(collected - (cash + yape))
  const paymentsMatch = toCents(paymentGap) === 0

  function setReturnedFor(id: number, max: number, raw: string) {
    setError(null)
    const n = Number.parseInt(raw, 10)
    const value = Number.isFinite(n) ? Math.min(Math.max(n, 0), max) : 0
    setReturned((prev) => ({ ...prev, [id]: value }))
  }

  function fillAll(mode: 'sold' | 'returned') {
    setError(null)
    setReturned(mode === 'sold' ? {} : Object.fromEntries(route.items.map((i) => [i.id, i.quantityOut])))
  }

  function splitAll(method: 'cash' | 'yape') {
    setError(null)
    const amount = collected.toFixed(2)
    setCashInput(method === 'cash' ? amount : '0')
    setYapeInput(method === 'yape' ? amount : '')
  }

  function submit() {
    if (!paymentsMatch) return
    setError(null)
    startTransition(async () => {
      const result = await closeRoute({
        routeId: route.id,
        collectedTotal: collected,
        cashAmount: cash,
        yapeAmount: yape,
        returns: route.items.map((i) => ({ itemId: i.id, returned: returned[i.id] ?? 0 })),
      })
      if (!result.ok) {
        setError(result.error)
        return
      }
      router.refresh()
      onClosed(result.data)
    })
  }

  const startedAt = new Date(route.createdAt).toLocaleTimeString('es-PE', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Lima',
  })

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 pb-48 pt-4 lg:pb-32">
      <header className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wider text-accent">Ruta activa</p>
          <p className="truncate text-lg font-bold text-foreground">{route.name}</p>
          <p className="text-sm text-muted-foreground">Salió a las {startedAt}</p>
        </div>
        <dl className="flex gap-4 text-right">
          <div>
            <dt className="text-xs text-muted-foreground">Salió</dt>
            <dd className="text-2xl font-extrabold tabular-nums text-foreground">{totalOut}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Vendido</dt>
            <dd className="text-2xl font-extrabold tabular-nums text-success">{totalSold}</dd>
          </div>
        </dl>
      </header>

      <section aria-labelledby="returns-title" className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <h2 id="returns-title" className="text-base font-bold text-foreground">
            1. Retornados y vendidos
          </h2>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => fillAll('sold')}
              className="h-9 rounded-lg bg-muted px-3 text-xs font-semibold text-foreground active:scale-[0.97]"
            >
              Todo vendido
            </button>
            <button
              type="button"
              onClick={() => fillAll('returned')}
              className="flex h-9 items-center gap-1 rounded-lg bg-muted px-3 text-xs font-semibold text-foreground active:scale-[0.97]"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Todo regresó
            </button>
          </div>
        </div>

        <table className="w-full table-fixed text-sm">
          <thead className="bg-muted/60 text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-2 text-left font-semibold">
                Producto
              </th>
              <th scope="col" className="w-14 px-1 py-2 text-center font-semibold">
                Salió
              </th>
              <th scope="col" className="w-20 px-1 py-2 text-center font-semibold">
                Regresó
              </th>
              <th scope="col" className="w-24 px-4 py-2 text-right font-semibold">
                Vendido
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-2.5">
                  <p className="truncate font-semibold text-foreground">{r.productName}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {r.variantLabel} · {formatPrice(r.unitPrice)}
                  </p>
                </td>
                <td className="px-1 py-2.5 text-center font-bold tabular-nums text-foreground">{r.quantityOut}</td>
                <td className="px-1 py-2.5 text-center">
                  <label className="sr-only" htmlFor={`ret-${r.id}`}>
                    Cantidad que regresó de {r.productName} {r.variantLabel}
                  </label>
                  <input
                    id={`ret-${r.id}`}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={r.quantityOut}
                    step={1}
                    value={r.back}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => setReturnedFor(r.id, r.quantityOut, e.target.value)}
                    className="h-11 w-16 rounded-lg border border-input bg-background text-center text-base font-bold tabular-nums text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                  />
                </td>
                <td className="px-4 py-2.5 text-right">
                  <p className={cn('text-lg font-extrabold tabular-nums', r.sold > 0 ? 'text-success' : 'text-muted-foreground')}>{r.sold}</p>
                  <p className="text-xs tabular-nums text-muted-foreground">{formatPrice(r.subtotal)}</p>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section aria-labelledby="prices-title" className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4">
        <h2 id="prices-title" className="text-base font-bold text-foreground">
          2. Ajuste de precios
        </h2>

        <div className="flex items-center justify-between rounded-xl bg-muted px-4 py-3">
          <div>
            <p className="text-sm font-medium text-foreground">Total teórico del sistema</p>
            <p className="text-xs text-muted-foreground">Precio base de catálogo</p>
          </div>
          <p className="text-xl font-bold tabular-nums text-foreground">{formatPrice(systemTotal)}</p>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="collected-total" className="text-sm font-semibold text-foreground">
              Total real cobrado
            </label>
            {collectedInput !== null && (
              <button
                type="button"
                onClick={() => setCollectedInput(null)}
                className="text-xs font-semibold text-primary underline-offset-2 hover:underline"
              >
                Usar total del sistema
              </button>
            )}
          </div>
          <div className="flex h-16 items-center rounded-2xl border-2 border-primary/40 bg-background px-4 focus-within:border-primary">
            <span className="text-xl font-bold text-muted-foreground">S/</span>
            <input
              id="collected-total"
              type="number"
              inputMode="decimal"
              min={0}
              step="0.10"
              value={collectedInput ?? systemTotal.toFixed(2)}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => {
                setError(null)
                setCollectedInput(e.target.value)
              }}
              className="ml-2 w-full min-w-0 bg-transparent text-3xl font-extrabold tabular-nums text-foreground outline-none"
            />
          </div>
        </div>

        <DifferenceTag difference={difference} />
      </section>

      <section aria-labelledby="payments-title" className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="payments-title" className="text-base font-bold text-foreground">
            3. Desglose de pagos
          </h2>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => splitAll('cash')}
              className="h-9 rounded-lg bg-muted px-3 text-xs font-semibold text-foreground active:scale-[0.97]"
            >
              Todo efectivo
            </button>
            <button
              type="button"
              onClick={() => splitAll('yape')}
              className="h-9 rounded-lg bg-muted px-3 text-xs font-semibold text-foreground active:scale-[0.97]"
            >
              Todo Yape
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <MoneyField
            id="cash-amount"
            label="Monto en Efectivo"
            icon={<Banknote className="size-4" aria-hidden="true" />}
            value={cashInput ?? cash.toFixed(2)}
            onChange={(v) => {
              setError(null)
              setCashInput(v)
            }}
          />
          <MoneyField
            id="yape-amount"
            label="Monto por Yape"
            icon={<Smartphone className="size-4" aria-hidden="true" />}
            value={yapeInput}
            placeholder="0.00"
            onChange={(v) => {
              setError(null)
              setYapeInput(v)
            }}
          />
        </div>

        <div
          aria-live="polite"
          className={cn(
            'flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold',
            paymentsMatch ? 'bg-success/15 text-success' : 'bg-destructive/10 text-destructive',
          )}
        >
          {paymentsMatch ? (
            <CheckCircle2 className="size-5 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="size-5 shrink-0" aria-hidden="true" />
          )}
          <span>
            {paymentsMatch
              ? `Cuadra: ${formatPrice(cash)} + ${formatPrice(yape)} = ${formatPrice(collected)}`
              : paymentGap > 0
                ? `No cuadra: faltan ${formatPrice(paymentGap)} para llegar a ${formatPrice(collected)}`
                : `No cuadra: sobran ${formatPrice(Math.abs(paymentGap))} sobre ${formatPrice(collected)}`}
          </span>
        </div>
      </section>

      <div className="fixed inset-x-0 bottom-16 z-30 border-t border-border bg-background/95 px-4 pb-3 pt-3 backdrop-blur lg:bottom-0 lg:pl-28">
        <div className="mx-auto flex max-w-2xl flex-col gap-2">
          {error && (
            <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
              {error}
            </p>
          )}
          <button
            type="button"
            onClick={submit}
            disabled={!paymentsMatch || pending}
            className="flex min-h-16 w-full items-center justify-center gap-3 rounded-2xl bg-accent px-5 py-3 text-left text-base font-bold leading-tight text-accent-foreground shadow-lg active:scale-[0.99] disabled:opacity-50 sm:text-lg"
          >
            {pending ? (
              <Loader2 className="size-6 shrink-0 animate-spin" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="size-6 shrink-0" aria-hidden="true" />
            )}
            <span>
              Guardar Cierre, Actualizar Stock y Registrar Dinero
              <span className="block text-sm font-semibold tabular-nums opacity-90">{formatPrice(collected)}</span>
            </span>
          </button>
        </div>
      </div>
    </div>
  )
}

function DifferenceTag({ difference }: { difference: number }) {
  const cents = toCents(difference)
  const tone =
    cents < 0 ? 'bg-destructive/10 text-destructive' : cents > 0 ? 'bg-success/15 text-success' : 'bg-muted text-muted-foreground'
  const note = cents < 0 ? 'Descuento especial' : cents > 0 ? 'Ajuste por redondeo' : 'Sin diferencia'
  const amount = cents === 0 ? formatPrice(0) : `${cents > 0 ? '+' : '-'}${formatPrice(Math.abs(difference))}`

  return (
    <p aria-live="polite" className={cn('flex items-center justify-between gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold', tone)}>
      <span>Diferencia</span>
      <span className="tabular-nums">
        {amount} ({note})
      </span>
    </p>
  )
}

function MoneyField({
  id,
  label,
  icon,
  value,
  placeholder,
  onChange,
}: {
  id: string
  label: string
  icon: React.ReactNode
  value: string
  placeholder?: string
  onChange: (value: string) => void
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-foreground">
        {icon}
        {label}
      </label>
      <div className="flex h-14 items-center rounded-xl border border-input bg-background px-3 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30">
        <span className="text-sm font-bold text-muted-foreground">S/</span>
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min={0}
          step="0.10"
          value={value}
          placeholder={placeholder}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => onChange(e.target.value)}
          className="ml-1.5 w-full min-w-0 bg-transparent text-xl font-bold tabular-nums text-foreground outline-none"
        />
      </div>
    </div>
  )
}
