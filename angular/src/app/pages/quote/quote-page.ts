import { Component, computed, inject, signal } from '@angular/core'
import { NgOptimizedImage } from '@angular/common'
import { RouterLink } from '@angular/router'
import {
  LucideFileDown,
  LucideLoaderCircle,
  LucideMessageCircle,
  LucideShoppingBag,
  LucideTrash2,
} from '@lucide/angular'
import { cartTotals, maxQuantity, resolveLines, type ResolvedLine } from '../../../domain/cart'
import { availableUnits, formatPrice, unitLabel, type SaleUnit } from '../../../domain/products'
import { buildWhatsAppMessage, downloadQuotePdf, whatsappUrl } from '../../../domain/quote'
import { productsResource } from '../../core/api'
import { CartService } from '../../core/cart.service'
import { PageHeader } from '../../shared/page-header'
import { QuantityStepper } from '../../shared/quantity-stepper'

@Component({
  selector: 'app-quote-page',
  imports: [
    NgOptimizedImage,
    RouterLink,
    PageHeader,
    QuantityStepper,
    LucideFileDown,
    LucideLoaderCircle,
    LucideMessageCircle,
    LucideShoppingBag,
    LucideTrash2,
  ],
  templateUrl: './quote-page.html',
})
export default class QuotePage {
  protected readonly cart = inject(CartService)
  private readonly productsRes = productsResource()

  protected readonly products = computed(() => (this.productsRes.hasValue() ? this.productsRes.value() : []))
  protected readonly resolved = computed(() => resolveLines(this.cart.lines(), this.products()))
  protected readonly totals = computed(() => cartTotals(this.resolved()))
  protected readonly baseUnits = computed(() => this.resolved().reduce((sum, l) => sum + l.baseUnits, 0))
  protected readonly empty = computed(() => this.resolved().length === 0)
  protected readonly whatsappHref = computed(() => whatsappUrl(buildWhatsAppMessage(this.resolved(), this.totals().total)))
  protected readonly downloading = signal(false)

  protected readonly formatPrice = formatPrice
  protected readonly unitLabel = unitLabel
  protected readonly availableUnits = availableUnits

  protected maxFor(line: ResolvedLine) {
    return maxQuantity(this.cart.lines(), this.products(), line.variantId, line.unit)
  }

  protected unitButtonLabel(line: ResolvedLine, unit: SaleUnit) {
    if (unit === 'Unidad') return 'Und.'
    return unit === 'Paquete' ? `Paq. x${line.product.packSize}` : `Caja x${line.product.boxSize}`
  }

  protected changeUnit(line: ResolvedLine, unit: SaleUnit) {
    this.cart.changeUnit(this.products(), line.variantId, line.unit, unit)
  }

  protected async download() {
    this.downloading.set(true)
    try {
      await downloadQuotePdf(this.resolved(), this.totals().total)
    } finally {
      this.downloading.set(false)
    }
  }
}
