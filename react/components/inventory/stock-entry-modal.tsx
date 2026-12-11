'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { availableUnits, unitFactor, type Product, type SaleUnit } from '@/lib/products'
import { addStockEntry } from '@/app/actions/inventory'
import { Modal } from '@/components/modal'

const field =
  'h-10 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20'
const labelCls = 'mb-1 block text-xs font-semibold text-muted-foreground'

type Props = { products: Product[]; defaultVariantId?: number; onClose: () => void }

export function StockEntryModal({ products, defaultVariantId, onClose }: Props) {
  const router = useRouter()
  const firstVariant = products.flatMap((p) => p.variants)[0]?.id
  const [variantId, setVariantId] = useState<number | undefined>(defaultVariantId ?? firstVariant)
  const [unit, setUnit] = useState<SaleUnit>('Unidad')
  const [quantity, setQuantity] = useState('1')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const product = products.find((p) => p.variants.some((v) => v.id === variantId))
  const variant = product?.variants.find((v) => v.id === variantId)
  const units = product ? availableUnits(product) : (['Unidad'] as SaleUnit[])
  const activeUnit = units.includes(unit) ? unit : 'Unidad'
  const qty = Number.parseInt(quantity, 10)
  const baseUnits = product && qty > 0 ? unitFactor(product, activeUnit) * qty : 0

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!variantId) return
    setError(null)
    startTransition(async () => {
      const result = await addStockEntry({ variantId, unit: activeUnit, quantity: qty, note })
      if (!result.ok) {
        setError(result.error)
        return
      }
      router.refresh()
      onClose()
    })
  }

  return (
    <Modal title="Entrada de mercadería" description="Ingresa compras al almacén. Se convierten automáticamente a unidades base." onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4 p-5">
        <div>
          <label htmlFor="e-variant" className={labelCls}>
            Producto y variante
          </label>
          <select id="e-variant" value={variantId} onChange={(e) => setVariantId(Number(e.target.value))} className={field}>
            {products.map((p) => (
              <optgroup key={p.id} label={`${p.code} · ${p.name}`}>
                {p.variants.map((v) => (
                  <option key={v.id} value={v.id}>
                    {p.name} — {v.label} (stock: {v.stock})
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>

        <fieldset>
          <legend className={labelCls}>Ingresar por</legend>
          <div className="grid grid-cols-3 gap-2">
            {units.map((u) => (
              <label
                key={u}
                className={cn(
                  'flex h-12 cursor-pointer flex-col items-center justify-center rounded-lg border-2 text-sm font-bold leading-tight transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/30',
                  activeUnit === u ? 'border-primary bg-primary/10 text-primary' : 'border-border text-foreground',
                )}
              >
                <input type="radio" name="unit" value={u} checked={activeUnit === u} onChange={() => setUnit(u)} className="sr-only" />
                {u}
                {product && u !== 'Unidad' && <span className="text-[11px] font-medium opacity-75">x{unitFactor(product, u)} u.</span>}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-3 sm:grid-cols-[140px_1fr]">
          <div>
            <label htmlFor="e-qty" className={labelCls}>
              Cantidad
            </label>
            <input id="e-qty" type="number" min={1} max={100000} required value={quantity} onChange={(e) => setQuantity(e.target.value)} className={field} />
          </div>
          <div>
            <label htmlFor="e-note" className={labelCls}>
              Nota / proveedor (opcional)
            </label>
            <input id="e-note" maxLength={140} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Factura F001-2345, Distribuidora Junín" className={field} />
          </div>
        </div>

        {variant && (
          <div className="flex items-center justify-between rounded-xl bg-secondary px-4 py-3 text-sm">
            <span className="text-muted-foreground">
              Stock actual <strong className="tabular-nums text-foreground">{variant.stock}</strong>
            </span>
            <span className="font-bold tabular-nums text-success">+{baseUnits} u.</span>
            <ArrowRight className="size-4 text-muted-foreground" aria-hidden="true" />
            <span className="text-muted-foreground">
              Nuevo <strong className="tabular-nums text-foreground">{variant.stock + baseUnits}</strong>
            </span>
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <button type="button" onClick={onClose} className="h-10 rounded-lg border border-border px-4 text-sm font-semibold hover:bg-muted">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={pending || !variantId || !(qty > 0)}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground hover:brightness-110 disabled:opacity-60"
          >
            {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            Registrar entrada
          </button>
        </div>
      </form>
    </Modal>
  )
}
