import { Component, computed, input } from '@angular/core'
import { RouterLink } from '@angular/router'
import {
  LucideArrowDownRight,
  LucideArrowRight,
  LucideArrowUpRight,
  LucideReceipt,
  LucideTicketPercent,
  LucideTriangleAlert,
  LucideWallet,
} from '@lucide/angular'
import { formatPrice } from '../../../domain/products'
import type { DashboardData } from '../../core/api-types'

function percent(part: number, total: number) {
  return total > 0 ? Math.round((part / total) * 100) : 0
}

@Component({
  selector: 'app-kpi-cards',
  imports: [
    RouterLink,
    LucideArrowDownRight,
    LucideArrowRight,
    LucideArrowUpRight,
    LucideReceipt,
    LucideTicketPercent,
    LucideTriangleAlert,
    LucideWallet,
  ],
  templateUrl: './kpi-cards.html',
})
export class KpiCards {
  readonly data = input.required<DashboardData>()

  protected readonly formatPrice = formatPrice
  protected readonly summary = computed(() => this.data().summary)
  protected readonly discounts = computed(() => this.data().discounts)
  protected readonly lowStock = computed(() => this.data().lowStock)
  protected readonly cashPct = computed(() => percent(this.summary().cash, this.summary().cash + this.summary().yape))
  protected readonly yapePct = computed(() => (this.summary().cash + this.summary().yape > 0 ? 100 - this.cashPct() : 0))
  protected readonly avgTicket = computed(() => (this.summary().tickets > 0 ? this.summary().total / this.summary().tickets : 0))
  protected readonly alerts = computed(() => this.lowStock().low + this.lowStock().out)
  protected readonly discountPct = computed(() => percent(this.discounts().total, this.summary().total + this.discounts().total))
  /** Change vs. the previous period in %, or null when there is nothing to compare with. */
  protected readonly change = computed(() => {
    const previous = this.data().previousTotal
    return previous > 0 ? ((this.summary().total - previous) / previous) * 100 : null
  })
  protected readonly changeLabel = computed(() => `${Math.abs(this.change() ?? 0).toFixed(1)}%`)
}
