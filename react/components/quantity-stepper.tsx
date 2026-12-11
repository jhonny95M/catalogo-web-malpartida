'use client'

import { Minus, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'

type Props = {
  value: number
  max: number
  onChange: (value: number) => void
  label: string
  size?: 'sm' | 'md'
}

export function QuantityStepper({ value, max, onChange, label, size = 'md' }: Props) {
  const box = size === 'sm' ? 'size-8' : 'size-9'
  return (
    <div className="inline-flex items-center rounded-lg border border-border bg-card">
      <button
        type="button"
        onClick={() => onChange(value - 1)}
        className={cn('grid place-items-center rounded-l-lg text-foreground hover:bg-muted', box)}
        aria-label={`Disminuir cantidad de ${label}`}
      >
        <Minus className="size-4" />
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={max}
        value={value}
        onChange={(e) => {
          const next = Number.parseInt(e.target.value, 10)
          if (!Number.isNaN(next)) onChange(Math.min(max, Math.max(0, next)))
        }}
        aria-label={`Cantidad de ${label}`}
        className="h-8 w-11 bg-transparent text-center text-sm font-bold tabular-nums text-foreground outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
      <button
        type="button"
        onClick={() => onChange(value + 1)}
        disabled={value >= max}
        className={cn('grid place-items-center rounded-r-lg text-foreground hover:bg-muted disabled:opacity-30', box)}
        aria-label={`Aumentar cantidad de ${label}`}
      >
        <Plus className="size-4" />
      </button>
    </div>
  )
}
