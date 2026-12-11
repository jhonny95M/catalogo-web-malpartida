import { Service, computed, signal } from '@angular/core'
import { setLineQuantity, switchLineUnit, type CartLine } from '../../domain/cart'
import type { Product, SaleUnit } from '../../domain/products'

/** In-memory quote cart shared by the catalog, cart page and navigation badge. */
@Service()
export class CartService {
  private readonly state = signal<CartLine[]>([])

  readonly lines = this.state.asReadonly()
  readonly count = computed(() => this.state().reduce((sum, line) => sum + line.quantity, 0))

  setQuantity(variantId: number, unit: SaleUnit, quantity: number) {
    this.state.update((lines) => setLineQuantity(lines, variantId, unit, quantity))
  }

  changeUnit(products: Product[], variantId: number, from: SaleUnit, to: SaleUnit) {
    this.state.update((lines) => switchLineUnit(lines, products, variantId, from, to))
  }

  clear() {
    this.state.set([])
  }
}
