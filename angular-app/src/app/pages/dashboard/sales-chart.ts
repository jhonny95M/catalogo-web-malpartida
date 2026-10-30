import { Component, computed, input, signal } from '@angular/core'
import { formatPrice } from '../../../domain/products'
import type { SeriesPoint } from '../../core/api-types'
import { compactSoles, niceTicks } from './chart-scale'

/**
 * Stacked cash/Yape bar chart built with HTML/CSS (replaces Recharts): renders fully on the server,
 * follows the theme tokens and needs no charting dependency.
 */
@Component({
  selector: 'app-sales-chart',
  host: { class: 'flex min-h-72 w-full flex-1', role: 'img', '[attr.aria-label]': 'ariaLabel()' },
  template: `
    <div class="flex w-16 shrink-0 flex-col-reverse justify-between pb-7 pr-2 text-right text-xs text-muted-foreground" aria-hidden="true">
      @for (tick of ticks(); track tick) {
        <span class="leading-none">{{ compact(tick) }}</span>
      }
    </div>
    <div class="relative flex min-w-0 flex-1 flex-col">
      <div class="relative flex-1">
        @for (tick of ticks(); track tick) {
          <span class="absolute inset-x-0 border-t border-border" [style.bottom.%]="(tick / top()) * 100" aria-hidden="true"></span>
        }
        <div class="absolute inset-0 flex items-end gap-2">
          @for (point of data(); track point.key; let i = $index) {
            <div
              data-testid="bar"
              class="relative flex h-full flex-1 cursor-default flex-col justify-end rounded-t-md hover:bg-muted/60"
              (mouseenter)="active.set(i)"
              (mouseleave)="active.set(null)"
            >
              <span class="mx-auto flex w-full max-w-14 flex-col justify-end" [style.height.%]="((point.cash + point.yape) / top()) * 100">
                <span class="rounded-t-md bg-yape" [style.flex-grow]="point.yape"></span>
                <span class="bg-primary" [style.flex-grow]="point.cash"></span>
              </span>
              @if (active() === i) {
                <div
                  class="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 min-w-44 -translate-x-1/2 rounded-xl border border-border bg-popover p-3 text-xs text-popover-foreground shadow-lg"
                >
                  <p class="mb-2 font-semibold capitalize">{{ point.label }}</p>
                  <dl class="flex flex-col gap-1">
                    <div class="flex justify-between gap-4">
                      <dt class="flex items-center gap-1.5 text-muted-foreground">
                        <span class="size-2 rounded-sm bg-primary" aria-hidden="true"></span>Efectivo
                      </dt>
                      <dd class="tabular-nums">{{ formatPrice(point.cash) }}</dd>
                    </div>
                    <div class="flex justify-between gap-4">
                      <dt class="flex items-center gap-1.5 text-muted-foreground">
                        <span class="size-2 rounded-sm bg-yape" aria-hidden="true"></span>Yape
                      </dt>
                      <dd class="tabular-nums">{{ formatPrice(point.yape) }}</dd>
                    </div>
                    <div class="mt-1 flex justify-between gap-4 border-t border-border pt-1.5 font-semibold">
                      <dt>Total</dt>
                      <dd class="tabular-nums">{{ formatPrice(point.cash + point.yape) }}</dd>
                    </div>
                  </dl>
                </div>
              }
            </div>
          }
        </div>
      </div>
      <div class="flex h-7 items-end gap-2 text-xs text-muted-foreground" aria-hidden="true">
        @for (point of data(); track point.key) {
          <span class="flex-1 truncate text-center">{{ point.label }}</span>
        }
      </div>
    </div>
  `,
})
export class SalesChart {
  readonly data = input.required<SeriesPoint[]>()

  protected readonly formatPrice = formatPrice
  protected readonly compact = compactSoles
  protected readonly active = signal<number | null>(null)
  protected readonly ticks = computed(() => niceTicks(Math.max(0, ...this.data().map((p) => p.cash + p.yape))))
  protected readonly top = computed(() => this.ticks().at(-1) ?? 1)
  protected readonly ariaLabel = computed(
    () => `Gráfico de ventas. ${this.data().map((p) => `${p.label}: ${formatPrice(p.cash + p.yape)}`).join(', ')}`,
  )
}
