import { Component, computed, input, linkedSignal, output } from '@angular/core'
import { NgOptimizedImage } from '@angular/common'
import { LucideChevronDown, LucideMinus, LucidePlus, LucideStar, LucideStore, LucideTruck } from '@lucide/angular'
import { formatPrice, getListPrice, getStockStatus, type Product } from '../../../domain/products'
import { StockBadge } from '../../shared/stock-badge'

export type QuantityChange = { variantId: number; delta: number }

@Component({
  selector: 'app-product-card',
  imports: [NgOptimizedImage, StockBadge, LucideChevronDown, LucideMinus, LucidePlus, LucideStar, LucideStore, LucideTruck],
  host: { class: 'flex flex-col overflow-hidden rounded-xl bg-card transition hover:shadow-md' },
  templateUrl: './product-card.html',
})
export class ProductCard {
  readonly product = input.required<Product>()
  /** Quantity of a variant already in the order (in units). */
  readonly quantityOf = input.required<(variantId: number) => number>()
  /** Largest unit quantity allowed for a variant given stock and the rest of the order. */
  readonly maxOf = input.required<(variantId: number) => number>()
  readonly quantityChange = output<QuantityChange>()

  protected readonly stars = [1, 2, 3, 4, 5]
  protected readonly formatPrice = formatPrice

  private readonly firstAvailable = computed(() => {
    const variants = this.product().variants
    return variants.find((v) => v.stock > 0) ?? variants[0]
  })
  protected readonly selectedId = linkedSignal(() => this.firstAvailable().id)
  protected readonly selected = computed(
    () => this.product().variants.find((v) => v.id === this.selectedId()) ?? this.firstAvailable(),
  )
  protected readonly status = computed(() => getStockStatus(this.selected().stock))
  protected readonly isOut = computed(() => this.status() === 'out')
  protected readonly quantity = computed(() => this.quantityOf()(this.selected().id))
  protected readonly max = computed(() => this.maxOf()(this.selected().id))
  protected readonly listPrice = computed(() => getListPrice(this.selected().price, this.product().discount))
  protected readonly selectId = computed(() => `variant-${this.product().id}`)
  protected readonly rounded = computed(() => Math.round(this.product().rating))

  protected select(event: Event) {
    this.selectedId.set(Number((event.target as HTMLSelectElement).value))
  }

  protected change(delta: number) {
    this.quantityChange.emit({ variantId: this.selected().id, delta })
  }
}
