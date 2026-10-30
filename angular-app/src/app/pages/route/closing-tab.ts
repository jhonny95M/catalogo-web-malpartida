import { Component, computed, input, output, signal } from '@angular/core'
import { LucideCircleCheck, LucideSunrise } from '@lucide/angular'
import { formatPrice } from '../../../domain/products'
import { formatDifference } from '../../../domain/route-closing'
import type { ActiveRoute, RouteClosing } from '../../core/api-types'
import { RouteClosingForm } from './route-closing-form'

@Component({
  selector: 'app-closing-tab',
  imports: [RouteClosingForm, LucideCircleCheck, LucideSunrise],
  host: { class: 'flex flex-1 flex-col' },
  template: `
    @if (result(); as r) {
      <div class="flex flex-1 flex-col items-center justify-center gap-5 px-6 py-12 text-center">
        <span class="grid size-16 place-items-center rounded-full bg-success/15 text-success">
          <svg lucideCircleCheck class="size-9" aria-hidden="true"></svg>
        </span>
        <div>
          <h2 class="text-2xl font-extrabold text-foreground">Ruta cerrada</h2>
          <p class="mt-1 text-muted-foreground">{{ r.saleId ? 'Venta #' + r.saleId + ' registrada' : 'No hubo ventas en esta ruta.' }}</p>
        </div>
        <dl class="grid w-full max-w-sm grid-cols-3 gap-2">
          <div class="rounded-2xl bg-card p-3 ring-1 ring-border">
            <dt class="text-xs text-muted-foreground">Vendido</dt>
            <dd class="text-xl font-bold tabular-nums text-foreground">{{ r.unitsSold }}</dd>
          </div>
          <div class="rounded-2xl bg-card p-3 ring-1 ring-border">
            <dt class="text-xs text-muted-foreground">Al almacén</dt>
            <dd class="text-xl font-bold tabular-nums text-foreground">{{ r.unitsReturned }}</dd>
          </div>
          <div class="rounded-2xl bg-card p-3 ring-1 ring-border">
            <dt class="text-xs text-muted-foreground">Total</dt>
            <dd class="text-xl font-bold tabular-nums text-foreground">{{ formatPrice(r.total) }}</dd>
          </div>
        </dl>
        @if (r.saleId) {
          <dl class="w-full max-w-sm divide-y divide-border rounded-2xl bg-card text-sm ring-1 ring-border">
            <div class="flex justify-between px-4 py-2.5">
              <dt class="text-muted-foreground">Efectivo</dt>
              <dd class="font-bold tabular-nums text-foreground">{{ formatPrice(r.cashAmount) }}</dd>
            </div>
            <div class="flex justify-between px-4 py-2.5">
              <dt class="text-muted-foreground">Yape</dt>
              <dd class="font-bold tabular-nums text-foreground">{{ formatPrice(r.yapeAmount) }}</dd>
            </div>
            <div class="flex justify-between px-4 py-2.5">
              <dt class="text-muted-foreground">Diferencia vs. sistema</dt>
              <dd class="font-bold tabular-nums text-foreground">{{ difference() }}</dd>
            </div>
          </dl>
        }
        <button
          type="button"
          (click)="newRoute()"
          class="h-14 w-full max-w-sm rounded-2xl bg-primary text-base font-bold text-primary-foreground active:scale-[0.98]"
        >
          Preparar nueva salida
        </button>
      </div>
    } @else if (activeRoute(); as route) {
      <app-route-closing-form [route]="route" (closed)="onClosed($event)" />
    } @else {
      <div class="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
        <span class="grid size-16 place-items-center rounded-full bg-muted text-muted-foreground">
          <svg lucideSunrise class="size-8" aria-hidden="true"></svg>
        </span>
        <div>
          <h2 class="text-xl font-bold text-foreground">No hay ruta activa</h2>
          <p class="mt-1 text-pretty text-muted-foreground">Registra la salida de almacén en la mañana para poder cerrarla aquí.</p>
        </div>
        <button
          type="button"
          (click)="goToDispatch.emit()"
          class="h-14 rounded-2xl bg-primary px-6 text-base font-bold text-primary-foreground active:scale-[0.98]"
        >
          Preparar salida
        </button>
      </div>
    }
  `,
})
export class ClosingTab {
  readonly activeRoute = input.required<ActiveRoute | null>()
  readonly routeClosed = output<void>()
  readonly goToDispatch = output<void>()

  protected readonly formatPrice = formatPrice
  protected readonly result = signal<RouteClosing | null>(null)
  protected readonly difference = computed(() => {
    const r = this.result()
    return r ? formatDifference(Math.round((r.total - r.systemTotal) * 100) / 100) : ''
  })

  protected onClosed(result: RouteClosing) {
    this.result.set(result)
    this.routeClosed.emit()
  }

  protected newRoute() {
    this.result.set(null)
    this.goToDispatch.emit()
  }
}
