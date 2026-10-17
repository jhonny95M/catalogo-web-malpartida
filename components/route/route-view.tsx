'use client'

import { useState } from 'react'
import { MoonStar, Sunrise } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Product } from '@/lib/products'
import type { ActiveRoute } from '@/lib/route-data'
import { ThemeToggle } from '@/components/theme-toggle'
import { DispatchTab } from './dispatch-tab'
import { ClosingTab } from './closing-tab'

type Tab = 'salida' | 'cierre'

const TABS: { value: Tab; label: string; hint: string; icon: typeof Sunrise }[] = [
  { value: 'salida', label: 'Salida', hint: 'Mañana', icon: Sunrise },
  { value: 'cierre', label: 'Cierre', hint: 'Noche', icon: MoonStar },
]

export function RouteView({ products, activeRoute }: { products: Product[]; activeRoute: ActiveRoute | null }) {
  const [tab, setTab] = useState<Tab>(activeRoute ? 'cierre' : 'salida')

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col">
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 px-4 pb-3 pt-4 backdrop-blur">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-accent">Ventas de calle</p>
            <h1 className="text-balance text-2xl font-extrabold leading-tight tracking-tight text-foreground">
              Control de Ventas de Calle y Ruta
            </h1>
          </div>
          <ThemeToggle />
        </div>

        <div role="tablist" aria-label="Pasos de la ruta" className="mt-4 grid grid-cols-2 gap-1 rounded-2xl bg-muted p-1">
          {TABS.map((t, index) => {
            const Icon = t.icon
            const selected = tab === t.value
            return (
              <button
                key={t.value}
                type="button"
                role="tab"
                id={`tab-${t.value}`}
                aria-selected={selected}
                aria-controls={`panel-${t.value}`}
                onClick={() => setTab(t.value)}
                className={cn(
                  'flex h-14 items-center justify-center gap-2 rounded-xl text-base font-bold transition',
                  selected ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground',
                )}
              >
                <Icon className="size-5" aria-hidden="true" />
                <span>
                  {index + 1}. {t.label}
                  <span className="ml-1 font-medium text-muted-foreground">· {t.hint}</span>
                </span>
                {t.value === 'cierre' && activeRoute && <span className="size-2 rounded-full bg-accent" aria-label="Ruta activa" />}
              </button>
            )
          })}
        </div>
      </header>

      <section id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`} className="flex flex-1 flex-col">
        {tab === 'salida' ? (
          <DispatchTab products={products} activeRoute={activeRoute} onDispatched={() => setTab('cierre')} onGoToClosing={() => setTab('cierre')} />
        ) : (
          <ClosingTab activeRoute={activeRoute} onGoToDispatch={() => setTab('salida')} />
        )}
      </section>
    </main>
  )
}
