import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core'
import {
  LucideBanknote,
  LucideCircleCheck,
  LucideLoaderCircle,
  LucideRotateCcw,
  LucideSmartphone,
  LucideTriangleAlert,
} from '@lucide/angular'
import { formatPrice } from '../../../domain/products'
import { computeClosing, formatDifference, toCents } from '../../../domain/route-closing'
import { ApiClient } from '../../core/api-client'
import type { ActiveRoute, RouteClosing } from '../../core/api-types'

/** Nightly closing of the active route with flexible real price (discounts/rounding) and payment split. */
@Component({
  selector: 'app-route-closing-form',
  imports: [LucideBanknote, LucideCircleCheck, LucideLoaderCircle, LucideRotateCcw, LucideSmartphone, LucideTriangleAlert],
  host: { class: 'flex flex-1 flex-col gap-4 px-4 pb-48 pt-4 lg:pb-32' },
  templateUrl: './route-closing-form.html',
})
export class RouteClosingForm {
  private readonly api = inject(ApiClient)

  readonly route = input.required<ActiveRoute>()
  readonly closed = output<RouteClosing>()

  protected readonly formatPrice = formatPrice
  protected readonly formatDifference = formatDifference

  // Form state resets whenever a different route is shown.
  private readonly routeId = computed(() => this.route().id)
  protected readonly returned = linkedSignal<number, Record<number, number>>({ source: this.routeId, computation: () => ({}) })
  protected readonly collectedInput = linkedSignal<number, string | null>({ source: this.routeId, computation: () => null })
  protected readonly cashInput = linkedSignal<number, string | null>({ source: this.routeId, computation: () => null })
  protected readonly yapeInput = linkedSignal<number, string>({ source: this.routeId, computation: () => '' })
  protected readonly error = signal<string | null>(null)
  protected readonly pending = signal(false)

  protected readonly closing = computed(() =>
    computeClosing(this.route().items, {
      returned: this.returned(),
      collectedInput: this.collectedInput(),
      cashInput: this.cashInput(),
      yapeInput: this.yapeInput(),
    }),
  )
  protected readonly differenceCents = computed(() => toCents(this.closing().difference))
  protected readonly startedAt = computed(() =>
    new Date(this.route().createdAt).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Lima' }),
  )
  protected readonly paymentStatus = computed(() => {
    const c = this.closing()
    if (c.paymentsMatch) return `Cuadra: ${formatPrice(c.cash)} + ${formatPrice(c.yape)} = ${formatPrice(c.collected)}`
    return c.paymentGap > 0
      ? `No cuadra: faltan ${formatPrice(c.paymentGap)} para llegar a ${formatPrice(c.collected)}`
      : `No cuadra: sobran ${formatPrice(Math.abs(c.paymentGap))} sobre ${formatPrice(c.collected)}`
  })

  protected value(event: Event) {
    this.error.set(null)
    return (event.target as HTMLInputElement).value
  }

  protected select(event: Event) {
    ;(event.target as HTMLInputElement).select()
  }

  protected setReturned(id: number, max: number, event: Event) {
    const input = event.target as HTMLInputElement
    const n = Number.parseInt(this.value(event), 10)
    const value = Number.isFinite(n) ? Math.min(Math.max(n, 0), max) : 0
    if (input.value !== '' && Number(input.value) !== value) input.value = String(value)
    this.returned.update((prev) => ({ ...prev, [id]: value }))
  }

  protected fillAll(mode: 'sold' | 'returned') {
    this.error.set(null)
    this.returned.set(mode === 'sold' ? {} : Object.fromEntries(this.route().items.map((i) => [i.id, i.quantityOut])))
  }

  protected splitAll(method: 'cash' | 'yape') {
    this.error.set(null)
    const amount = this.closing().collected.toFixed(2)
    this.cashInput.set(method === 'cash' ? amount : '0')
    this.yapeInput.set(method === 'yape' ? amount : '')
  }

  protected async submit() {
    const c = this.closing()
    if (!c.paymentsMatch) return
    this.error.set(null)
    this.pending.set(true)
    const result = await this.api.send<{ ok: true; data: RouteClosing }>('POST', '/api/routes/close', {
      routeId: this.route().id,
      collectedTotal: c.collected,
      cashAmount: c.cash,
      yapeAmount: c.yape,
      returns: this.route().items.map((i) => ({ itemId: i.id, returned: this.returned()[i.id] ?? 0 })),
    })
    this.pending.set(false)
    if (!result.ok) {
      this.error.set(result.error)
      return
    }
    this.closed.emit(result.data)
  }
}
