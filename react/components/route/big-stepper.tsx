'use client'

import { Minus, Plus } from 'lucide-react'

type Props = {
  value: number
  max: number
  onChange: (value: number) => void
  label: string
}

export function BigStepper({ value, max, onChange, label }: Props) {
  const clamp = (n: number) => Math.min(max, Math.max(0, n))

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => onChange(clamp(value - 1))}
        disabled={value <= 0}
        className="grid size-12 place-items-center rounded-2xl bg-muted text-foreground active:scale-95 disabled:opacity-40"
        aria-label={`Quitar una unidad de ${label}`}
      >
        <Minus className="size-5" aria-hidden="true" />
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={max}
        value={value}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const next = Number.parseInt(e.target.value, 10)
          onChange(Number.isNaN(next) ? 0 : clamp(next))
        }}
        aria-label={`Cantidad de ${label}`}
        className="h-12 w-14 rounded-2xl border border-input bg-background text-center text-lg font-bold tabular-nums text-foreground outline-none focus:border-primary [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
      <button
        type="button"
        onClick={() => onChange(clamp(value + 1))}
        disabled={value >= max}
        className="grid size-12 place-items-center rounded-2xl bg-primary text-primary-foreground active:scale-95 disabled:opacity-40"
        aria-label={`Agregar una unidad de ${label}`}
      >
        <Plus className="size-5" aria-hidden="true" />
      </button>
    </div>
  )
}
