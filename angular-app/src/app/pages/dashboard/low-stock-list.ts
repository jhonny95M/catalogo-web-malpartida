import { Component, computed, input } from '@angular/core'
import { RouterLink } from '@angular/router'
import { LucidePackageCheck } from '@lucide/angular'
import { getStockStatus } from '../../../domain/products'
import type { DashboardData } from '../../core/api-types'
import { StockBadge } from '../../shared/stock-badge'

const VISIBLE = 7

@Component({
  selector: 'app-low-stock-list',
  imports: [RouterLink, StockBadge, LucidePackageCheck],
  template: `
    <section aria-labelledby="low-stock-title" class="flex h-full flex-col gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm">
      <header class="flex items-center justify-between gap-3">
        <div>
          <h2 id="low-stock-title" class="text-base font-semibold text-foreground">Alertas de stock</h2>
          <p class="mt-0.5 text-sm text-muted-foreground">Variantes con 10 unidades o menos</p>
        </div>
        <a routerLink="/inventario" class="text-sm font-semibold text-primary hover:underline">Ver todo</a>
      </header>

      @if (visible().length === 0) {
        <div class="flex flex-1 flex-col items-center justify-center gap-2 py-8 text-center">
          <svg lucidePackageCheck class="size-8 text-success" aria-hidden="true"></svg>
          <p class="text-sm font-medium text-foreground">Todo el inventario está en buen nivel</p>
        </div>
      } @else {
        <ul class="flex flex-col divide-y divide-border">
          @for (item of visible(); track item.variantId) {
            <li class="flex items-center justify-between gap-3 py-2.5">
              <div class="min-w-0">
                <p class="truncate text-sm font-medium text-foreground">{{ item.name }}</p>
                <p class="truncate text-xs text-muted-foreground">{{ item.label }}</p>
              </div>
              <div class="flex shrink-0 items-center gap-2">
                <span class="text-sm font-semibold tabular-nums text-foreground">{{ item.stock }} u.</span>
                <app-stock-badge [status]="getStockStatus(item.stock)" />
              </div>
            </li>
          }
        </ul>
      }

      @if (hidden() > 0) {
        <p class="text-xs text-muted-foreground">+{{ hidden() }} variantes más con stock bajo</p>
      }
    </section>
  `,
})
export class LowStockList {
  readonly lowStock = input.required<DashboardData['lowStock']>()

  protected readonly getStockStatus = getStockStatus
  protected readonly visible = computed(() => this.lowStock().items.slice(0, VISIBLE))
  protected readonly hidden = computed(() => this.lowStock().items.length - this.visible().length)
}
