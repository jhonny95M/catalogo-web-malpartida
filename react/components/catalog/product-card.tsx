'use client'

import Image from 'next/image'
import { useState } from 'react'
import { ChevronDown, Minus, Plus, Star, Store, Truck } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatPrice, getListPrice, getStockStatus, type Product } from '@/lib/products'
import { StockBadge } from './stock-badge'

type ProductCardProps = {
  product: Product
  quantityFor: (variantId: number) => number
  maxFor: (variantId: number) => number
  onChangeQuantity: (variantId: number, delta: number) => void
}

export function ProductCard({ product, quantityFor, maxFor, onChangeQuantity }: ProductCardProps) {
  const firstAvailable = product.variants.find((v) => v.stock > 0) ?? product.variants[0]
  const [selectedId, setSelectedId] = useState(firstAvailable.id)
  const selected = product.variants.find((v) => v.id === selectedId) ?? firstAvailable
  const status = getStockStatus(selected.stock)
  const quantity = quantityFor(selected.id)
  const isOut = status === 'out'
  const atMax = quantity >= maxFor(selected.id)
  const listPrice = getListPrice(selected.price, product.discount)
  const selectId = `variant-${product.id}`

  return (
    <article className="flex flex-col overflow-hidden rounded-xl bg-card transition hover:shadow-md">
      <div className="relative aspect-square border-b border-border bg-card">
        <Image
          src={product.image || '/placeholder.svg'}
          alt={product.name}
          fill
          sizes="(min-width: 1280px) 22vw, (min-width: 640px) 33vw, 50vw"
          className={cn('object-cover', isOut && 'opacity-50 grayscale')}
        />
        <StockBadge status={status} className="absolute left-2 top-2" />
      </div>

      <div className="flex flex-1 flex-col gap-2 p-3 sm:p-4">
        <div>
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{product.brand}</p>
          <h3 className="line-clamp-2 text-pretty text-sm font-bold leading-snug text-card-foreground sm:text-[15px]">
            {product.name}
          </h3>
        </div>

        <div>
          <label htmlFor={selectId} className="mb-1 block text-[11px] text-muted-foreground">
            {product.variantType}
          </label>
          <div className="relative flex items-center">
            {selected.swatch && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-2.5 size-3.5 rounded-full border border-black/15"
                style={{ backgroundColor: selected.swatch }}
              />
            )}
            <select
              id={selectId}
              value={selected.id}
              onChange={(e) => setSelectedId(Number(e.target.value))}
              className={cn(
                'h-9 w-full cursor-pointer appearance-none truncate rounded-md border border-border bg-card pr-8 text-sm text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20',
                selected.swatch ? 'pl-8' : 'pl-2.5',
              )}
            >
              {product.variants.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                  {v.stock <= 0 ? ' (agotado)' : ''}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 size-4 text-muted-foreground" aria-hidden="true" />
          </div>
        </div>

        <div className="mt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className={cn('text-lg font-bold', listPrice ? 'text-sale' : 'text-foreground')}>{formatPrice(selected.price)}</p>
            {product.discount && (
              <span className="rounded-sm bg-sale px-1 py-px text-[11px] font-bold text-white">-{product.discount}%</span>
            )}
          </div>
          {listPrice && <p className="text-xs text-muted-foreground line-through">{formatPrice(listPrice)}</p>}
        </div>

        {product.delivery && (
          <p className="inline-flex w-fit items-center gap-1 rounded-sm bg-primary/10 px-1.5 py-0.5 text-xs font-medium text-primary">
            {product.delivery === 'Delivery hoy' ? (
              <Truck className="size-3.5" aria-hidden="true" />
            ) : (
              <Store className="size-3.5" aria-hidden="true" />
            )}
            {product.delivery}
          </p>
        )}

        <div className="flex items-center gap-1">
          <div className="flex" role="img" aria-label={`Calificación ${product.rating} de 5`}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Star
                key={n}
                aria-hidden="true"
                className={cn('size-3.5', n <= Math.round(product.rating) ? 'fill-warning text-warning' : 'fill-muted text-muted')}
              />
            ))}
          </div>
          <span className="text-[11px] text-muted-foreground">({product.reviews})</span>
        </div>

        <div className="mt-auto pt-2">
          {quantity > 0 ? (
            <div className="flex h-10 items-center justify-between rounded-full bg-primary text-primary-foreground">
              <button
                type="button"
                onClick={() => onChangeQuantity(selected.id, -1)}
                className="grid size-10 place-items-center rounded-full"
                aria-label={`Quitar una unidad de ${product.name}`}
              >
                <Minus className="size-4" />
              </button>
              <span className="text-sm font-bold" aria-live="polite">
                {quantity} en pedido
              </span>
              <button
                type="button"
                onClick={() => onChangeQuantity(selected.id, 1)}
                disabled={atMax}
                className="grid size-10 place-items-center rounded-full disabled:opacity-40"
                aria-label={`Agregar una unidad de ${product.name}`}
              >
                <Plus className="size-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onChangeQuantity(selected.id, 1)}
              disabled={isOut || maxFor(selected.id) < 1}
              className="h-10 w-full rounded-full bg-foreground text-sm font-bold text-background transition hover:bg-primary disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
            >
              {isOut ? 'Sin stock' : 'Agregar al pedido'}
            </button>
          )}
        </div>
      </div>
    </article>
  )
}
