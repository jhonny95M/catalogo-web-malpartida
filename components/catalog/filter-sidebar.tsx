'use client'

import { cn } from '@/lib/utils'
import { CATEGORIES, type Category } from '@/lib/products'

type FilterSidebarProps = {
  category: Category | 'Todos'
  onCategoryChange: (value: Category | 'Todos') => void
  onlyInStock: boolean
  onOnlyInStockChange: (value: boolean) => void
  onlyDeals: boolean
  onOnlyDealsChange: (value: boolean) => void
  total: number
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'rounded-md border px-2.5 py-1 text-sm transition',
        active
          ? 'border-primary bg-primary/10 font-semibold text-primary'
          : 'border-border bg-secondary text-foreground hover:border-primary/40',
      )}
    >
      {children}
    </button>
  )
}

export function FilterSidebar({
  category,
  onCategoryChange,
  onlyInStock,
  onOnlyInStockChange,
  onlyDeals,
  onOnlyDealsChange,
  total,
}: FilterSidebarProps) {
  return (
    <aside className="hidden w-64 shrink-0 self-start rounded-xl bg-card p-5 lg:sticky lg:top-36 lg:block">
      <h2 className="text-lg font-bold text-foreground">{category === 'Todos' ? 'Catálogo' : category}</h2>
      <p className="mt-1 text-xs text-muted-foreground">Resultados ({total})</p>

      <div className="mt-5 border-t border-border pt-4">
        <h3 className="mb-2.5 text-sm font-bold text-foreground">Categoría</h3>
        <div className="flex flex-wrap gap-2">
          <Chip active={category === 'Todos'} onClick={() => onCategoryChange('Todos')}>
            Todos
          </Chip>
          {CATEGORIES.map((c) => (
            <Chip key={c} active={category === c} onClick={() => onCategoryChange(c)}>
              {c}
            </Chip>
          ))}
        </div>
      </div>

      <div className="mt-5 border-t border-border pt-4">
        <h3 className="mb-2.5 text-sm font-bold text-foreground">Disponibilidad</h3>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
          <input
            type="checkbox"
            checked={onlyInStock}
            onChange={(e) => onOnlyInStockChange(e.target.checked)}
            className="size-4 accent-primary"
          />
          Solo productos con stock
        </label>
      </div>

      <div className="mt-5 border-t border-border pt-4">
        <h3 className="mb-2.5 text-sm font-bold text-foreground">Promociones</h3>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
          <input
            type="checkbox"
            checked={onlyDeals}
            onChange={(e) => onOnlyDealsChange(e.target.checked)}
            className="size-4 accent-primary"
          />
          Solo con descuento
        </label>
      </div>
    </aside>
  )
}
