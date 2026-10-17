'use client'

import Link from 'next/link'
import { MapPin, Search, ShoppingBag, X } from 'lucide-react'
import { BrandLogo } from '@/components/brand-logo'

type CatalogHeaderProps = {
  query: string
  onQueryChange: (value: string) => void
  cartCount: number
}

export function CatalogHeader({ query, onQueryChange, cartCount }: CatalogHeaderProps) {
  return (
    <header className="sticky top-0 z-20 bg-card shadow-sm">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 lg:flex-nowrap lg:py-4">
        <Link href="/" aria-label="Inversiones Malpartida, inicio">
          <BrandLogo showTagline />
        </Link>

        <div className="order-3 w-full lg:order-none lg:flex-1">
          <form role="search" onSubmit={(e) => e.preventDefault()} className="relative">
            <label htmlFor="search" className="sr-only">
              Buscar productos
            </label>
            <input
              id="search"
              type="search"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="Buscar en Inv. Malpartida"
              className="h-11 w-full rounded-full border border-foreground/70 bg-card pl-5 pr-24 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                onClick={() => onQueryChange('')}
                className="absolute right-12 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-muted"
                aria-label="Limpiar búsqueda"
              >
                <X className="size-4" />
              </button>
            )}
            <button
              type="submit"
              className="absolute right-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-foreground text-background"
              aria-label="Buscar"
            >
              <Search className="size-4" />
            </button>
          </form>
        </div>

        <div className="ml-auto flex items-center gap-4 lg:ml-0">
          <p className="hidden text-sm leading-tight text-foreground md:block">
            <span className="block font-bold">Hola, vecino</span>
            <span className="text-xs text-muted-foreground">Pide por WhatsApp</span>
          </p>
          <Link href="/carrito" className="relative text-foreground" aria-label={`Ver cotización: ${cartCount} productos`}>
            <ShoppingBag className="size-7" aria-hidden="true" />
            <span className="absolute -right-2 -top-1.5 grid min-w-5 place-items-center rounded-full bg-accent px-1 text-[11px] font-bold text-accent-foreground">
              {cartCount}
            </span>
          </Link>
        </div>
      </div>

      <div className="border-t border-border">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-2 text-sm text-foreground">
          <MapPin className="size-4 text-primary" aria-hidden="true" />
          <span className="min-w-0 truncate">
            <strong>Calle Brasil con 28 de Julio</strong>, San Martín - Pangoa
          </span>
          <span className="ml-auto hidden shrink-0 text-xs text-muted-foreground md:inline">
            Delivery gratis desde S/ 80 en San Martín de Pangoa
          </span>
        </div>
      </div>
    </header>
  )
}
