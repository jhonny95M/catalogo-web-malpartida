const STEPS = [1, 2, 2.5, 5, 10]

/** Y-axis ticks from 0 on a round step (1, 2, 2.5 or 5 × 10ⁿ) with about four intervals. */
export function niceTicks(max: number): number[] {
  if (max <= 0) return [0, 1, 2, 3, 4]
  const raw = max / 4
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  const step = (STEPS.find((s) => s * magnitude >= raw) ?? 10) * magnitude
  const count = Math.ceil(max / step)
  return Array.from({ length: count + 1 }, (_, i) => i * step)
}

export function compactSoles(value: number) {
  return value >= 1000 ? `S/ ${(value / 1000).toFixed(1)}k` : `S/ ${value}`
}
