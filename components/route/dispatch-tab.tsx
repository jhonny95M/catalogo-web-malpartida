'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Loader2, PackagePlus, Search, Truck, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatPrice, type Category, type Product } from '@/lib/products'
import type { ActiveRoute } from '@/lib/route-data'
import { dispatchRoute } from '@/app/actions/routes'
import { normalize } from '@/components/catalog/catalog'
import { BigStepper } from './big-stepper'

type Template = { name: string; category: Category; perVariant: number }

const TEMPLATES: Template[] = [
  { name: 'Kit Librería', category: 'Librería', perVariant: 5 },
  { name: 'Kit Licores', category: 'Licores', perVariant: 3 },
  { name: 'Kit Mercería', category: 'Mercería', perVariant: 5 },
  { name: 'Kit Varios', category: 'Varios', perVariant: 4 },
]

type Row = { variantId: number; productName: string; variantLabel: string; price: number; stock: number; category: Category; brand: string }

type Props = {
  products: Product[]
  activeRoute: ActiveRoute | null
  onDispatched: () => void
  onGoToClosing: () => void
}

export function DispatchTab({ products, activeRoute, onDispatched, onGoToClosing }: Props) {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [quantities, setQuantities] = useState<Record<number, number>>({})
  const [routeName, setRouteName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const rows = useMemo<Row[]>(
    () =>
      products.flatMap((p) =>
        p.variants.map((v) => ({
          variantId: v.id,
          productName: p.name,
          variantLabel: v.label,
          price: v.price,
          stock: v.stock,
          category: p.category,
          brand: p.brand,
        })),
      ),
    [products],
  )

  const visible = useMemo(() => {
    const q = normalize(query.trim())
    if (!q) return rows
    return rows.filter((r) => normalize(`${r.productName} ${r.variantLabel} ${r.brand} ${r.category}`).includes(q))
  }, [rows, query])

  const selected = rows.filter((r) => (quantities[r.variantId] ?? 0) > 0)
  const totalUnits = selected.reduce((sum, r) => sum + quantities[r.variantId], 0)
  const totalValue = selected.reduce((sum, r) => sum + quantities[r.variantId] * r.price, 0)

  function setQty(variantId: number, value: number) {
    setError(null)
    setQuantities((prev) => {
      const next = { ...prev }
      if (value <= 0) delete next[variantId]
      else next[variantId] = value
      return next
    })
  }

  function applyTemplate(template: Template) {
    setError(null)
    setQuantities((prev) => {
      const next = { ...prev }
      for (const r of rows) {
        if (r.category !== template.category || r.stock <= 0) continue
        next[r.variantId] = Math.min(r.stock, (next[r.variantId] ?? 0) + template.perVariant)
      }
      return next
    })
  }

  function confirm() {
    if (selected.length === 0) return
    setError(null)
    startTransition(async () => {
      const result = await dispatchRoute({
        name: routeName,
        lines: selected.map((r) => ({ variantId: r.variantId, quantity: quantities[r.variantId] })),
      })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setQuantities({})
      setRouteName('')
      router.refresh()
      onDispatched()
    })
  }

  if (activeRoute) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
        <span className="grid size-16 place-items-center rounded-full bg-accent/15 text-accent">
          <Truck className="size-8" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-xl font-bold text-foreground">{activeRoute.name} está en la calle</h2>
          <p className="mt-1 text-pretty text-muted-foreground">
            Cierra la ruta activa en la noche antes de preparar una nueva salida.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToClosing}
          className="flex h-14 items-center gap-2 rounded-2xl bg-primary px-6 text-base font-bold text-primary-foreground active:scale-[0.98]"
        >
          Ir al cierre nocturno
          <ArrowRight className="size-5" aria-hidden="true" />
        </button>
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col pb-44 lg:pb-28">
      <div className="flex flex-col gap-3 px-4 pt-4">
        <label className="relative block">
          <span className="sr-only">Buscar producto</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar producto, color o marca"
            className="h-14 w-full rounded-2xl border border-input bg-card pl-12 pr-12 text-base text-foreground outline-none placeholder:text-muted-foreground focus:border-primary"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-xl text-muted-foreground"
              aria-label="Limpiar búsqueda"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          )}
        </label>

        <div>
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wider text-muted-foreground">Plantillas de ruta</h2>
          <div className="grid grid-cols-2 gap-2">
            {TEMPLATES.map((t) => (
              <button
                key={t.name}
                type="button"
                onClick={() => applyTemplate(t)}
                className="flex h-16 flex-col items-start justify-center rounded-2xl border border-border bg-card px-4 text-left active:scale-[0.98]"
              >
                <span className="flex items-center gap-1.5 text-base font-bold text-foreground">
                  <PackagePlus className="size-4 text-primary" aria-hidden="true" />
                  {t.name}
                </span>
                <span className="text-xs text-muted-foreground">+{t.perVariant} de cada variante</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <ul className="mt-4 flex flex-col divide-y divide-border border-y border-border bg-card">
        {visible.map((r) => {
          const qty = quantities[r.variantId] ?? 0
          const label = `${r.productName} ${r.variantLabel}`
          return (
            <li key={r.variantId} className={cn('flex items-center gap-3 px-4 py-3', qty > 0 && 'bg-primary/5')}>
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-semibold text-foreground">{r.productName}</p>
                <p className="truncate text-sm text-muted-foreground">
                  {r.variantLabel} · {formatPrice(r.price)}
                </p>
                <p className={cn('text-xs font-medium', r.stock === 0 ? 'text-destructive' : 'text-muted-foreground')}>
                  Almacén: {r.stock - qty} u.
                </p>
              </div>
              <BigStepper value={qty} max={r.stock} onChange={(v) => setQty(r.variantId, v)} label={label} />
            </li>
          )
        })}
        {visible.length === 0 && <li className="px-4 py-10 text-center text-muted-foreground">No hay productos para “{query}”.</li>}
      </ul>

      <div className="fixed inset-x-0 bottom-16 z-30 border-t border-border bg-background/95 px-4 pb-3 pt-3 backdrop-blur lg:bottom-0 lg:pl-28">
        <div className="mx-auto flex max-w-2xl flex-col gap-2">
          {error && (
            <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
              {error}
            </p>
          )}
          {selected.length > 0 && (
            <input
              value={routeName}
              onChange={(e) => setRouteName(e.target.value)}
              placeholder="Nombre de la ruta (opcional, ej: Ruta Belén)"
              aria-label="Nombre de la ruta"
              maxLength={60}
              className="h-12 w-full rounded-xl border border-input bg-card px-4 text-base text-foreground outline-none placeholder:text-muted-foreground focus:border-primary"
            />
          )}
          <button
            type="button"
            onClick={confirm}
            disabled={selected.length === 0 || pending}
            className="flex h-16 w-full items-center justify-between gap-3 rounded-2xl bg-primary px-5 text-primary-foreground active:scale-[0.99] disabled:opacity-50"
          >
            <span className="flex items-center gap-2 text-lg font-bold">
              {pending ? <Loader2 className="size-5 animate-spin" aria-hidden="true" /> : <Truck className="size-5" aria-hidden="true" />}
              Confirmar Salida a Ruta
            </span>
            <span className="text-right text-sm font-semibold leading-tight tabular-nums">
              {totalUnits} u.
              <br />
              <span className="font-normal opacity-80">{formatPrice(totalValue)}</span>
            </span>
          </button>
        </div>
      </div>
    </div>
  )
}
