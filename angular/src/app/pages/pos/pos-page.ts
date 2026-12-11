import { Component, computed, inject, signal } from '@angular/core'
import { NgOptimizedImage } from '@angular/common'
import {
  LucideBanknote,
  LucideDynamicIcon,
  LucideLoaderCircle,
  LucidePackageSearch,
  LucidePrinter,
  LucideSearch,
  LucideSmartphone,
  LucideTrash2,
  LucideX,
} from '@lucide/angular'
import { cartTotals, maxQuantity, resolveLines, setLineQuantity, switchLineUnit, type CartLine, type ResolvedLine } from '../../../domain/cart'
import {
  CATEGORIES,
  availableUnits,
  formatPrice,
  getStockStatus,
  type Category,
  type SaleUnit,
} from '../../../domain/products'
import { normalize } from '../../../domain/search'
import { productsResource } from '../../core/api'
import { ApiClient } from '../../core/api-client'
import type { PaymentMethod, SaleInput, SaleTicket } from '../../core/api-types'
import { QuantityStepper } from '../../shared/quantity-stepper'
import { StockBadge } from '../../shared/stock-badge'
import { SaleTicketDialog } from './sale-ticket-dialog'

const PAYMENTS = [
  { value: 'Efectivo' as PaymentMethod, icon: LucideBanknote.icon },
  { value: 'Yape/Plin' as PaymentMethod, icon: LucideSmartphone.icon },
]

const DOC_PATTERN = /^(\d{8}|\d{11})$/

@Component({
  selector: 'app-pos-page',
  imports: [
    NgOptimizedImage,
    QuantityStepper,
    StockBadge,
    SaleTicketDialog,
    LucideDynamicIcon,
    LucideLoaderCircle,
    LucidePackageSearch,
    LucidePrinter,
    LucideSearch,
    LucideTrash2,
    LucideX,
  ],
  templateUrl: './pos-page.html',
})
export default class PosPage {
  private readonly api = inject(ApiClient)
  private readonly productsRes = productsResource()

  protected readonly categories: (Category | 'Todos')[] = ['Todos', ...CATEGORIES]
  protected readonly payments = PAYMENTS
  protected readonly today = new Date().toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' })
  protected readonly formatPrice = formatPrice
  protected readonly availableUnits = availableUnits
  protected readonly getStockStatus = getStockStatus

  protected readonly query = signal('')
  protected readonly category = signal<Category | 'Todos'>('Todos')
  protected readonly brand = signal('Todas')
  protected readonly color = signal('Todos')
  protected readonly lines = signal<CartLine[]>([])
  protected readonly payment = signal<PaymentMethod>('Efectivo')
  protected readonly customerName = signal('')
  protected readonly customerDoc = signal('')
  protected readonly error = signal<string | null>(null)
  protected readonly ticket = signal<SaleTicket | null>(null)
  protected readonly pending = signal(false)

  protected readonly products = computed(() => (this.productsRes.hasValue() ? this.productsRes.value() : []))
  protected readonly brands = computed(() => [...new Set(this.products().map((p) => p.brand))].sort())
  protected readonly colors = computed(() =>
    [
      ...new Set(
        this.products()
          .filter((p) => p.variantType === 'Color')
          .flatMap((p) => p.variants.map((v) => v.label)),
      ),
    ].sort(),
  )

  protected readonly results = computed(() => {
    const q = normalize(this.query().trim())
    const category = this.category()
    const brand = this.brand()
    const color = this.color()
    return this.products().flatMap((p) =>
      p.variants
        .filter(
          (v) =>
            (category === 'Todos' || p.category === category) &&
            (brand === 'Todas' || p.brand === brand) &&
            (color === 'Todos' || (p.variantType === 'Color' && v.label === color)) &&
            (!q || normalize(`${p.code} ${p.name} ${p.brand} ${v.label}`).includes(q)),
        )
        .map((v) => ({ product: p, variant: v })),
    )
  })

  protected readonly resolved = computed(() => resolveLines(this.lines(), this.products()))
  protected readonly total = computed(() => cartTotals(this.resolved()).total)
  protected readonly docValid = computed(() => !this.customerDoc() || DOC_PATTERN.test(this.customerDoc()))
  /** Base units of each variant already in the sale. */
  private readonly inSale = computed(() => {
    const map = new Map<number, number>()
    for (const line of this.resolved()) map.set(line.variantId, (map.get(line.variantId) ?? 0) + line.baseUnits)
    return map
  })

  protected inSaleOf(variantId: number) {
    return this.inSale().get(variantId) ?? 0
  }

  protected maxFor(line: ResolvedLine) {
    return maxQuantity(this.lines(), this.products(), line.variantId, line.unit)
  }

  protected unitOptionLabel(line: ResolvedLine, unit: SaleUnit) {
    return unit === 'Unidad' ? 'Unidad' : `${unit} x${unit === 'Paquete' ? line.product.packSize : line.product.boxSize}`
  }

  protected add(variantId: number) {
    const lines = this.lines()
    const current = lines.find((l) => l.variantId === variantId && l.unit === 'Unidad')?.quantity ?? 0
    const max = maxQuantity(lines, this.products(), variantId, 'Unidad')
    if (current < max) this.lines.set(setLineQuantity(lines, variantId, 'Unidad', current + 1))
  }

  protected setQuantity(line: ResolvedLine, quantity: number) {
    this.lines.update((lines) => setLineQuantity(lines, line.variantId, line.unit, quantity))
  }

  protected changeUnit(line: ResolvedLine, event: Event) {
    const to = (event.target as HTMLSelectElement).value as SaleUnit
    this.lines.update((lines) => switchLineUnit(lines, this.products(), line.variantId, line.unit, to))
  }

  protected value(event: Event) {
    return (event.target as HTMLInputElement | HTMLSelectElement).value
  }

  protected setDoc(event: Event) {
    const input = event.target as HTMLInputElement
    const digits = input.value.replace(/\D/g, '').slice(0, 11)
    input.value = digits
    this.customerDoc.set(digits)
  }

  protected async submit() {
    this.error.set(null)
    this.pending.set(true)
    const input: SaleInput = {
      lines: this.lines(),
      paymentMethod: this.payment(),
      customerName: this.customerName(),
      customerDoc: this.customerDoc(),
    }
    const result = await this.api.send<{ ok: true; ticket: SaleTicket }>('POST', '/api/sales', input)
    this.pending.set(false)
    if (!result.ok) {
      this.error.set(result.error)
      return
    }
    this.ticket.set(result.ticket)
    this.lines.set([])
    this.customerName.set('')
    this.customerDoc.set('')
    this.productsRes.reload()
  }
}
