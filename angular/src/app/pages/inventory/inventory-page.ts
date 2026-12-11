import { Component, computed, signal } from '@angular/core'
import { NgOptimizedImage } from '@angular/common'
import {
  LucideBoxes,
  LucideDynamicIcon,
  LucidePackageOpen,
  LucidePackagePlus,
  LucidePencil,
  LucidePlus,
  LucideSearch,
  LucideTrendingUp,
  LucideTriangleAlert,
} from '@lucide/angular'
import { CATEGORIES, formatPrice, getStockStatus, type Category, type Product } from '../../../domain/products'
import { normalize } from '../../../domain/search'
import { productsResource } from '../../core/api'
import { PageHeader } from '../../shared/page-header'
import { StockBadge } from '../../shared/stock-badge'
import { ProductFormModal } from './product-form-modal'
import { StockEntryModal } from './stock-entry-modal'
import { inputValue } from './form-styles'

type ModalState = { type: 'create' } | { type: 'edit'; product: Product } | { type: 'entry'; variantId?: number } | null

/** Stock expressed in whole packs/boxes plus loose units ("2 + 6 u."), or "—" when not sold that way. */
export function equivalent(stock: number, size: number) {
  if (size <= 1) return '—'
  const whole = Math.floor(stock / size)
  const rest = stock % size
  return rest ? `${whole} + ${rest} u.` : String(whole)
}

@Component({
  selector: 'app-inventory-page',
  imports: [
    NgOptimizedImage,
    PageHeader,
    StockBadge,
    ProductFormModal,
    StockEntryModal,
    LucideDynamicIcon,
    LucidePackagePlus,
    LucidePencil,
    LucidePlus,
    LucideSearch,
  ],
  templateUrl: './inventory-page.html',
})
export default class InventoryPage {
  private readonly productsRes = productsResource()

  protected readonly categories = CATEGORIES
  protected readonly formatPrice = formatPrice
  protected readonly getStockStatus = getStockStatus
  protected readonly equivalent = equivalent
  protected readonly value = inputValue

  protected readonly query = signal('')
  protected readonly category = signal<Category | 'Todos'>('Todos')
  protected readonly onlyLow = signal(false)
  protected readonly modal = signal<ModalState>(null)

  protected readonly products = computed(() => (this.productsRes.hasValue() ? this.productsRes.value() : []))
  protected readonly editing = computed(() => {
    const modal = this.modal()
    return modal?.type === 'edit' ? modal.product : undefined
  })
  protected readonly entryVariantId = computed(() => {
    const modal = this.modal()
    return modal?.type === 'entry' ? modal.variantId : undefined
  })

  protected readonly stats = computed(() => {
    const products = this.products()
    const all = products.flatMap((p) => p.variants)
    const low = all.filter((v) => getStockStatus(v.stock) !== 'in').length
    return [
      { label: 'Productos', value: String(products.length), icon: LucideBoxes.icon, alert: false },
      {
        label: 'Unidades en stock',
        value: all.reduce((s, v) => s + v.stock, 0).toLocaleString('es-PE'),
        icon: LucidePackageOpen.icon,
        alert: false,
      },
      { label: 'Variantes por reponer', value: String(low), icon: LucideTriangleAlert.icon, alert: low > 0 },
      {
        label: 'Valor del inventario',
        value: formatPrice(all.reduce((s, v) => s + v.stock * v.price, 0)),
        icon: LucideTrendingUp.icon,
        alert: false,
      },
    ]
  })

  protected readonly filtered = computed(() => {
    const q = normalize(this.query().trim())
    const category = this.category()
    const onlyLow = this.onlyLow()
    return this.products()
      .filter((p) => category === 'Todos' || p.category === category)
      .filter((p) => !q || normalize(`${p.code} ${p.name} ${p.brand} ${p.variants.map((v) => v.label).join(' ')}`).includes(q))
      .map((p) => ({ ...p, variants: onlyLow ? p.variants.filter((v) => getStockStatus(v.stock) !== 'in') : p.variants }))
      .filter((p) => p.variants.length > 0 || (!onlyLow && p.variants.length === 0))
  })

  protected edit(productId: number) {
    const product = this.products().find((p) => p.id === productId)
    if (product) this.modal.set({ type: 'edit', product })
  }

  protected saved() {
    this.modal.set(null)
    this.productsRes.reload()
  }
}
