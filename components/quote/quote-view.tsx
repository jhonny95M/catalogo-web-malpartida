'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useState } from 'react'
import { FileDown, Loader2, MessageCircle, ShoppingBag, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { cartTotals, maxQuantity, resolveLines } from '@/lib/cart'
import { useCart } from '@/lib/cart-context'
import { availableUnits, formatPrice, unitLabel, type Product, type SaleUnit } from '@/lib/products'
import { buildWhatsAppMessage, downloadQuotePdf, whatsappUrl } from '@/lib/quote'
import { PageHeader } from '@/components/page-header'
import { QuantityStepper } from '@/components/quantity-stepper'

export function QuoteView({ products }: { products: Product[] }) {
  const { lines, setQuantity, changeUnit, clear } = useCart()
  const [downloading, setDownloading] = useState(false)
  const resolved = resolveLines(lines, products)
  const { count, total } = cartTotals(resolved)
  const empty = resolved.length === 0

  async function handleDownload() {
    setDownloading(true)
    try {
      await downloadQuotePdf(resolved, total)
    } finally {
      setDownloading(false)
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Vista cliente"
        title="Cotizador y carrito"
        description="Ajusta cantidades por unidad, paquete o caja. Envía tu pedido por WhatsApp o descarga la cotización en PDF."
        actions={
          !empty && (
            <button
              type="button"
              onClick={clear}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium text-foreground hover:bg-muted"
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Vaciar
            </button>
          )
        }
      />

      <main className="mx-auto grid max-w-7xl gap-4 px-4 py-5 lg:grid-cols-[1fr_360px] lg:px-6">
        {empty ? (
          <section className="flex flex-col items-center gap-3 rounded-xl bg-card px-6 py-16 text-center lg:col-span-2">
            <span className="grid size-14 place-items-center rounded-full bg-primary/10 text-primary">
              <ShoppingBag className="size-7" aria-hidden="true" />
            </span>
            <h2 className="text-lg font-bold text-foreground">Tu cotización está vacía</h2>
            <p className="max-w-sm text-sm text-muted-foreground">Agrega productos desde el catálogo para armar tu pedido.</p>
            <Link href="/" className="mt-2 inline-flex h-10 items-center rounded-full bg-foreground px-5 text-sm font-bold text-background hover:bg-primary">
              Ir al catálogo
            </Link>
          </section>
        ) : (
          <>
            <section aria-labelledby="items-title" className="overflow-hidden rounded-xl bg-card">
              <h2 id="items-title" className="sr-only">
                Productos en la cotización
              </h2>
              <div className="hidden grid-cols-[1fr_150px_130px_110px_40px] gap-3 border-b border-border bg-secondary px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground md:grid">
                <span>Producto</span>
                <span>Presentación</span>
                <span>Cantidad</span>
                <span className="text-right">Subtotal</span>
                <span className="sr-only">Quitar</span>
              </div>
              <ul className="divide-y divide-border">
                {resolved.map((line) => {
                  const max = maxQuantity(lines, products, line.variantId, line.unit)
                  const units = availableUnits(line.product)
                  return (
                    <li
                      key={line.key}
                      className="grid grid-cols-[64px_1fr] gap-3 px-4 py-4 md:grid-cols-[1fr_150px_130px_110px_40px] md:items-center"
                    >
                      <div className="contents md:flex md:items-center md:gap-3">
                        <div className="relative size-16 shrink-0 overflow-hidden rounded-lg border border-border bg-card">
                          <Image src={line.product.image || '/placeholder.svg'} alt="" fill sizes="64px" className="object-cover" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{line.product.brand}</p>
                          <p className="text-pretty text-sm font-bold leading-snug text-foreground">{line.product.name}</p>
                          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                            {line.variant.swatch && (
                              <span className="size-3 rounded-full border border-black/15" style={{ backgroundColor: line.variant.swatch }} aria-hidden="true" />
                            )}
                            {line.product.variantType}: {line.variant.label} · {formatPrice(line.unitPrice)} c/u
                          </p>
                        </div>
                      </div>

                      <div className="col-span-2 flex flex-wrap items-center justify-between gap-3 md:contents">
                        <div className="flex gap-1" role="group" aria-label={`Presentación de ${line.product.name}`}>
                          {units.map((unit) => (
                            <button
                              key={unit}
                              type="button"
                              onClick={() => changeUnit(products, line.variantId, line.unit, unit as SaleUnit)}
                              aria-pressed={unit === line.unit}
                              title={unitLabel(line.product, unit)}
                              className={cn(
                                'rounded-md border px-2 py-1 text-xs font-medium transition',
                                unit === line.unit ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-foreground hover:border-primary/40',
                              )}
                            >
                              {unit === 'Unidad' ? 'Und.' : unit === 'Paquete' ? `Paq. x${line.product.packSize}` : `Caja x${line.product.boxSize}`}
                            </button>
                          ))}
                        </div>
                        <QuantityStepper
                          value={line.quantity}
                          max={max}
                          label={line.product.name}
                          onChange={(q) => setQuantity(line.variantId, line.unit, q)}
                        />
                        <p className="text-right text-base font-bold tabular-nums text-foreground">{formatPrice(line.subtotal)}</p>
                        <button
                          type="button"
                          onClick={() => setQuantity(line.variantId, line.unit, 0)}
                          className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive"
                          aria-label={`Quitar ${line.product.name}`}
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>

            <aside aria-labelledby="summary-title" className="h-fit rounded-xl bg-card p-5 lg:sticky lg:top-5">
              <h2 id="summary-title" className="text-lg font-bold text-foreground">
                Resumen de cotización
              </h2>
              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between text-muted-foreground">
                  <dt>Productos distintos</dt>
                  <dd className="tabular-nums">{resolved.length}</dd>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <dt>Ítems (presentaciones)</dt>
                  <dd className="tabular-nums">{count}</dd>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <dt>Unidades base</dt>
                  <dd className="tabular-nums">{resolved.reduce((s, l) => s + l.baseUnits, 0)}</dd>
                </div>
                <div className="flex items-baseline justify-between border-t border-border pt-3">
                  <dt className="font-bold text-foreground">Total</dt>
                  <dd className="text-2xl font-extrabold tabular-nums text-foreground">{formatPrice(total)}</dd>
                </div>
              </dl>
              <p className="mt-1 text-xs text-muted-foreground">Precios incluyen IGV. Sujeto a disponibilidad de stock.</p>

              <div className="mt-5 flex flex-col gap-2">
                <a
                  href={whatsappUrl(buildWhatsAppMessage(resolved, total))}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex h-12 items-center justify-center gap-2 rounded-xl bg-whatsapp text-sm font-bold text-white transition hover:brightness-95"
                >
                  <MessageCircle className="size-5" aria-hidden="true" />
                  Enviar a WhatsApp
                </a>
                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={downloading}
                  className="flex h-12 items-center justify-center gap-2 rounded-xl border-2 border-foreground text-sm font-bold text-foreground transition hover:bg-foreground hover:text-background disabled:opacity-60"
                >
                  {downloading ? <Loader2 className="size-5 animate-spin" aria-hidden="true" /> : <FileDown className="size-5" aria-hidden="true" />}
                  Descargar Cotización (PDF)
                </button>
                <Link href="/" className="mt-1 text-center text-sm font-medium text-primary hover:underline">
                  Seguir comprando
                </Link>
              </div>
            </aside>
          </>
        )}
      </main>
    </>
  )
}
