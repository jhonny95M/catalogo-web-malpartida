import { Component, computed, input } from '@angular/core'
import type { StockStatus } from '../../domain/products'

const STOCK_STYLES: Record<StockStatus, { label: string; className: string }> = {
  in: { label: 'En Stock', className: 'bg-success text-white' },
  low: { label: 'Pocas Unidades', className: 'bg-warning text-warning-foreground' },
  out: { label: 'Agotado', className: 'bg-foreground text-background' },
}

@Component({
  selector: 'app-stock-badge',
  host: {
    class: 'inline-flex items-center rounded-sm px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide',
    '[class]': 'style().className',
  },
  template: `{{ style().label }}`,
})
export class StockBadge {
  readonly status = input.required<StockStatus>()
  protected readonly style = computed(() => STOCK_STYLES[this.status()])
}
