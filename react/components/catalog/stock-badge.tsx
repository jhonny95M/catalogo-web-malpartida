import { cn } from '@/lib/utils'
import type { StockStatus } from '@/lib/products'

const STOCK_STYLES: Record<StockStatus, { label: string; className: string }> = {
  in: { label: 'En Stock', className: 'bg-success text-white' },
  low: { label: 'Pocas Unidades', className: 'bg-warning text-warning-foreground' },
  out: { label: 'Agotado', className: 'bg-foreground text-background' },
}

export function StockBadge({ status, className }: { status: StockStatus; className?: string }) {
  const style = STOCK_STYLES[status]
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-sm px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide',
        style.className,
        className,
      )}
    >
      {style.label}
    </span>
  )
}
