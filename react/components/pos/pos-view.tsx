'use client'

import Image from 'next/image'
import { useMemo, useState, useTransition } from 'react'
import { Banknote, Loader2, PackageSearch, Printer, Search, Smartphone, Trash2, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { cartTotals, maxQuantity, resolveLines, setLineQuantity, switchLineUnit, type CartLine } from '@/lib/cart'
import { CATEGORIES, availableUnits, formatPrice, getStockStatus, type Category, type Product, type SaleUnit } from '@/lib/products'
import { registerSale, type PaymentMethod, type SaleTicket } from '@/app/actions/sales'
import { StockBadge } from '@/components/catalog/stock-badge'
import { QuantityStepper } from '@/components/quantity-stepper'
import { normalize } from '@/components/catalog/catalog'
import { SaleTicketDialog } from './sale-ticket'

const PAYMENTS: { value: PaymentMethod; icon: typeof Banknote }[] = [
  { value: 'Efectivo', icon: Banknote },
  { value: 'Yape/Plin', icon: Smartphone },
]

export function PosView({ products }: { products: Product[] }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<Category | 'Todos'>('Todos')
  const [brand, setBrand] = useState('Todas')
  const [color, setColor] = useState('Todos')
  const [lines, setLines] = useState<CartLine[]>([])
  const [payment, setPayment] = useState<PaymentMethod>('Efectivo')
  const [customerName, setCustomerName] = useState('')
  const [customerDoc, setCustomerDoc] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [ticket, setTicket] = useState<SaleTicket | null>(null)
  const [pending, startTransition] = useTransition()

  const brands = useMemo(() => [...new Set(products.map((p) => p.brand))].sort(), [products])
  const colors = useMemo(
    () => [...new Set(products.filter((p) => p.variantType === 'Color').flatMap((p) => p.variants.map((v) => v.label)))].sort(),
    [products],
  )

  const results = useMemo(() => {
    const q = normalize(query.trim())
    return products.flatMap((p) =>
      p.variants
        .filter(
          (v) =>
            (category === 'Todos' || p.category === category) &&
            (brand === 'Todas' || p.brand === brand) &&
            (color === 'Todos' || (p.variantType === 'Color' && v.label === color)) &&
            (!q || normalize(`${p.code} ${p.name} ${p.brand} ${v.label}`).includes(q)),
        )
        .map((v) => ({ product: p, variant: v })),
    )
  }, [products, query, category, brand, color])

  const resolved = resolveLines(lines, products)
  const { total } = cartTotals(resolved)
  const docValid = !customerDoc || /^(\d{8}|\d{11})$/.test(customerDoc)

  function add(variantId: number) {
    const current = lines.find((l) => l.variantId === variantId && l.unit === 'Unidad')?.quantity ?? 0
    const max = maxQuantity(lines, products, variantId, 'Unidad')
    if (current < max) setLines((prev) => setLineQuantity(prev, variantId, 'Unidad', current + 1))
  }

  function submit() {
    setError(null)
    startTransition(async () => {
      const result = await registerSale({ lines, paymentMethod: payment, customerName, customerDoc })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setTicket(result.ticket)
      setLines([])
      setCustomerName('')
      setCustomerDoc('')
    })
  }

  const selectClass =
    'h-9 rounded-lg border border-border bg-card px-2.5 text-sm text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20'

  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh lg:min-h-0">
      <header className="border-b border-border bg-card print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 lg:px-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-accent">Vista administrador</p>
            <h1 className="text-xl font-extrabold tracking-tight text-foreground lg:text-2xl">POS · Ventas mostrador</h1>
          </div>
          <p className="text-sm text-muted-foreground">
            {new Date().toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[1fr_420px] print:hidden">
        <section aria-label="Buscar productos" className="flex min-h-0 flex-col gap-3 p-4 lg:p-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <label htmlFor="pos-search" className="sr-only">
              Buscar por código, nombre o marca
            </label>
            <input
              id="pos-search"
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por código, nombre o marca…"
              className="h-11 w-full rounded-xl border border-border bg-card pl-9 pr-9 text-sm text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-muted"
                aria-label="Limpiar búsqueda"
              >
                <X className="size-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-1" role="group" aria-label="Categoría">
              {(['Todos', ...CATEGORIES] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCategory(c)}
                  aria-pressed={category === c}
                  className={cn(
                    'rounded-full border px-3 py-1 text-xs font-medium transition',
                    category === c ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground hover:border-primary/40',
                  )}
                >
                  {c}
                </button>
              ))}
            </div>
            <div className="ml-auto flex gap-2">
              <label className="sr-only" htmlFor="pos-brand">
                Marca
              </label>
              <select id="pos-brand" value={brand} onChange={(e) => setBrand(e.target.value)} className={selectClass}>
                <option value="Todas">Marca: todas</option>
                {brands.map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </select>
              <label className="sr-only" htmlFor="pos-color">
                Color
              </label>
              <select id="pos-color" value={color} onChange={(e) => setColor(e.target.value)} className={selectClass}>
                <option value="Todos">Color: todos</option>
                {colors.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {results.length === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-xl bg-card py-16 text-center">
                <PackageSearch className="size-10 text-muted-foreground" aria-hidden="true" />
                <p className="font-semibold text-foreground">Sin resultados</p>
              </div>
            ) : (
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                {results.map(({ product, variant }) => {
                  const inCart = resolved.filter((l) => l.variantId === variant.id).reduce((s, l) => s + l.baseUnits, 0)
                  const remaining = variant.stock - inCart
                  const disabled = remaining <= 0
                  return (
                    <li key={variant.id}>
                      <button
                        type="button"
                        onClick={() => add(variant.id)}
                        disabled={disabled}
                        className="group flex h-full w-full flex-col overflow-hidden rounded-xl border border-border bg-card text-left transition hover:border-primary hover:shadow-sm disabled:cursor-not-allowed disabled:opacity-55"
                      >
                        <div className="relative aspect-[4/3] w-full">
                          <Image src={product.image || '/placeholder.svg'} alt="" fill sizes="200px" className="object-cover" />
                          <StockBadge status={getStockStatus(variant.stock)} className="absolute left-1.5 top-1.5" />
                          {inCart > 0 && (
                            <span className="absolute right-1.5 top-1.5 grid min-w-6 place-items-center rounded-full bg-accent px-1.5 text-xs font-bold text-accent-foreground">
                              {inCart}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-1 flex-col gap-0.5 p-2.5">
                          <p className="font-mono text-[10px] text-muted-foreground">{product.code}</p>
                          <p className="line-clamp-2 text-[13px] font-bold leading-snug text-foreground">{product.name}</p>
                          <p className="flex items-center gap-1 text-xs text-muted-foreground">
                            {variant.swatch && <span className="size-2.5 rounded-full border border-black/15" style={{ backgroundColor: variant.swatch }} aria-hidden="true" />}
                            {variant.label} · {Math.max(0, remaining)} u.
                          </p>
                          <p className="mt-auto pt-1 text-sm font-extrabold tabular-nums text-foreground">{formatPrice(variant.price)}</p>
                        </div>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </section>

        <section aria-labelledby="active-sale" className="flex min-h-0 flex-col border-t border-border bg-card lg:border-l lg:border-t-0">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 id="active-sale" className="font-bold text-foreground">
              Venta activa
            </h2>
            {resolved.length > 0 && (
              <button type="button" onClick={() => setLines([])} className="text-xs font-medium text-muted-foreground hover:text-destructive">
                Limpiar
              </button>
            )}
          </div>

          <ul className="min-h-40 flex-1 divide-y divide-border overflow-y-auto">
            {resolved.length === 0 && (
              <li className="px-4 py-10 text-center text-sm text-muted-foreground">Toca un producto para agregarlo a la venta.</li>
            )}
            {resolved.map((line) => (
              <li key={line.key} className="flex flex-col gap-2 px-4 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-foreground">{line.product.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {line.variant.label} · {formatPrice(line.unitPrice)} c/u
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLines((prev) => setLineQuantity(prev, line.variantId, line.unit, 0))}
                    className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive"
                    aria-label={`Quitar ${line.product.name}`}
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label className="sr-only" htmlFor={`unit-${line.key}`}>
                    Presentación
                  </label>
                  <select
                    id={`unit-${line.key}`}
                    value={line.unit}
                    onChange={(e) => setLines((prev) => switchLineUnit(prev, products, line.variantId, line.unit, e.target.value as SaleUnit))}
                    className={cn(selectClass, 'h-8 text-xs')}
                  >
                    {availableUnits(line.product).map((u) => (
                      <option key={u} value={u}>
                        {u === 'Unidad' ? 'Unidad' : `${u} x${u === 'Paquete' ? line.product.packSize : line.product.boxSize}`}
                      </option>
                    ))}
                  </select>
                  <QuantityStepper
                    size="sm"
                    value={line.quantity}
                    max={maxQuantity(lines, products, line.variantId, line.unit)}
                    label={line.product.name}
                    onChange={(q) => setLines((prev) => setLineQuantity(prev, line.variantId, line.unit, q))}
                  />
                  <p className="w-20 text-right text-sm font-bold tabular-nums text-foreground">{formatPrice(line.subtotal)}</p>
                </div>
              </li>
            ))}
          </ul>

          <div className="flex flex-col gap-3 border-t border-border bg-secondary p-4">
            <fieldset>
              <legend className="mb-1.5 text-xs font-semibold text-muted-foreground">Medio de pago</legend>
              <div className="grid grid-cols-2 gap-2">
                {PAYMENTS.map(({ value, icon: Icon }) => (
                  <label
                    key={value}
                    className={cn(
                      'flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border-2 text-sm font-bold transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/30',
                      payment === value ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-card text-foreground',
                    )}
                  >
                    <input type="radio" name="payment" value={value} checked={payment === value} onChange={() => setPayment(value)} className="sr-only" />
                    <Icon className="size-4" aria-hidden="true" />
                    {value}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="grid grid-cols-[1fr_130px] gap-2">
              <legend className="mb-1.5 text-xs font-semibold text-muted-foreground">Boleta simple (opcional)</legend>
              <label className="sr-only" htmlFor="cust-name">
                Nombre del cliente
              </label>
              <input
                id="cust-name"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                maxLength={80}
                placeholder="Nombre del cliente"
                className="h-10 rounded-lg border border-border bg-card px-3 text-sm outline-none focus-visible:border-primary"
              />
              <label className="sr-only" htmlFor="cust-doc">
                DNI o RUC
              </label>
              <input
                id="cust-doc"
                value={customerDoc}
                onChange={(e) => setCustomerDoc(e.target.value.replace(/\D/g, '').slice(0, 11))}
                inputMode="numeric"
                placeholder="DNI / RUC"
                aria-invalid={!docValid}
                className={cn(
                  'h-10 rounded-lg border bg-card px-3 text-sm tabular-nums outline-none focus-visible:border-primary',
                  docValid ? 'border-border' : 'border-destructive',
                )}
              />
            </fieldset>

            <div className="flex items-baseline justify-between">
              <span className="text-sm font-semibold text-muted-foreground">Total a cobrar</span>
              <span className="text-3xl font-extrabold tabular-nums text-foreground">{formatPrice(total)}</span>
            </div>

            {error && (
              <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={submit}
              disabled={pending || resolved.length === 0 || !docValid}
              className="flex h-14 items-center justify-center gap-2 rounded-xl bg-primary text-base font-extrabold text-primary-foreground transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pending ? <Loader2 className="size-5 animate-spin" aria-hidden="true" /> : <Printer className="size-5" aria-hidden="true" />}
              Registrar Venta / Imprimir Ticket
            </button>
          </div>
        </section>
      </div>

      {ticket && <SaleTicketDialog ticket={ticket} onClose={() => setTicket(null)} />}
    </div>
  )
}
