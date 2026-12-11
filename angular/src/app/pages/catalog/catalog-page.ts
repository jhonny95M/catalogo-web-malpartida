import { Component, computed, inject, signal } from '@angular/core'
import { LucidePackageSearch } from '@lucide/angular'
import { cartTotals, maxQuantity, resolveLines } from '../../../domain/cart'
import { filterCatalog, type SortOption } from '../../../domain/catalog'
import type { Category } from '../../../domain/products'
import { productsResource } from '../../core/api'
import { CartService } from '../../core/cart.service'
import { CatalogHeader } from './catalog-header'
import { CategoryTiles } from './category-tiles'
import { FilterSidebar } from './filter-sidebar'
import { ProductCard, type QuantityChange } from './product-card'
import { PromoBanner } from './promo-banner'
import { WhatsAppOrderBar } from './whatsapp-order-bar'

@Component({
  selector: 'app-catalog-page',
  imports: [CatalogHeader, CategoryTiles, FilterSidebar, ProductCard, PromoBanner, WhatsAppOrderBar, LucidePackageSearch],
  templateUrl: './catalog-page.html',
})
export default class CatalogPage {
  private readonly cart = inject(CartService)
  private readonly productsRes = productsResource()

  protected readonly query = signal('')
  protected readonly category = signal<Category | 'Todos'>('Todos')
  protected readonly onlyInStock = signal(false)
  protected readonly onlyDeals = signal(false)
  protected readonly sort = signal<SortOption>('recomendados')

  // value() throws while the resource is in error state, so guard with hasValue().
  protected readonly products = computed(() => (this.productsRes.hasValue() ? this.productsRes.value() : []))
  protected readonly loadError = computed(() => this.productsRes.error() !== undefined)
  protected readonly filtered = computed(() =>
    filterCatalog(this.products(), {
      query: this.query(),
      category: this.category(),
      onlyInStock: this.onlyInStock(),
      onlyDeals: this.onlyDeals(),
      sort: this.sort(),
    }),
  )
  protected readonly resolved = computed(() => resolveLines(this.cart.lines(), this.products()))
  protected readonly totals = computed(() => cartTotals(this.resolved()))

  protected readonly quantityOf = (variantId: number) =>
    this.cart.lines().find((l) => l.variantId === variantId && l.unit === 'Unidad')?.quantity ?? 0
  protected readonly maxOf = (variantId: number) => maxQuantity(this.cart.lines(), this.products(), variantId, 'Unidad')

  protected changeQuantity({ variantId, delta }: QuantityChange) {
    const next = Math.min(this.maxOf(variantId), Math.max(0, this.quantityOf(variantId) + delta))
    this.cart.setQuantity(variantId, 'Unidad', next)
  }

  protected setSort(event: Event) {
    this.sort.set((event.target as HTMLSelectElement).value as SortOption)
  }
}
