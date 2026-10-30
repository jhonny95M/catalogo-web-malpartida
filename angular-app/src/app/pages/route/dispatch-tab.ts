import { Component, computed, inject, input, output, signal } from '@angular/core'
import { LucideArrowRight, LucideLoaderCircle, LucidePackagePlus, LucideSearch, LucideTruck, LucideX } from '@lucide/angular'
import { formatPrice, type Category, type Product } from '../../../domain/products'
import { normalize } from '../../../domain/search'
import { ApiClient } from '../../core/api-client'
import type { ActiveRoute } from '../../core/api-types'
import { BigStepper } from './big-stepper'

type Template = { name: string; category: Category; perVariant: number }

const TEMPLATES: Template[] = [
  { name: 'Kit Librería', category: 'Librería', perVariant: 5 },
  { name: 'Kit Licores', category: 'Licores', perVariant: 3 },
  { name: 'Kit Mercería', category: 'Mercería', perVariant: 5 },
  { name: 'Kit Varios', category: 'Varios', perVariant: 4 },
]

type Row = { variantId: number; productName: string; variantLabel: string; price: number; stock: number; category: Category; brand: string }

@Component({
  selector: 'app-dispatch-tab',
  imports: [BigStepper, LucideArrowRight, LucideLoaderCircle, LucidePackagePlus, LucideSearch, LucideTruck, LucideX],
  host: { class: 'flex flex-1 flex-col' },
  templateUrl: './dispatch-tab.html',
})
export class DispatchTab {
  private readonly api = inject(ApiClient)

  readonly products = input.required<Product[]>()
  readonly activeRoute = input.required<ActiveRoute | null>()
  readonly dispatched = output<void>()
  readonly goToClosing = output<void>()

  protected readonly templates = TEMPLATES
  protected readonly formatPrice = formatPrice

  protected readonly query = signal('')
  protected readonly quantities = signal<Record<number, number>>({})
  protected readonly routeName = signal('')
  protected readonly error = signal<string | null>(null)
  protected readonly pending = signal(false)

  private readonly rows = computed<Row[]>(() =>
    this.products().flatMap((p) =>
      p.variants.map((v) => ({
        variantId: v.id,
        productName: p.name,
        variantLabel: v.label,
        price: v.price,
        stock: v.stock,
        category: p.category,
        brand: p.brand,
      })),
    ),
  )
  protected readonly visible = computed(() => {
    const q = normalize(this.query().trim())
    if (!q) return this.rows()
    return this.rows().filter((r) => normalize(`${r.productName} ${r.variantLabel} ${r.brand} ${r.category}`).includes(q))
  })
  protected readonly selected = computed(() => this.rows().filter((r) => (this.quantities()[r.variantId] ?? 0) > 0))
  protected readonly totalUnits = computed(() => this.selected().reduce((sum, r) => sum + this.quantities()[r.variantId], 0))
  protected readonly totalValue = computed(() =>
    this.selected().reduce((sum, r) => sum + this.quantities()[r.variantId] * r.price, 0),
  )

  protected qtyOf(variantId: number) {
    return this.quantities()[variantId] ?? 0
  }

  protected value(event: Event) {
    return (event.target as HTMLInputElement).value
  }

  protected setQty(variantId: number, value: number) {
    this.error.set(null)
    this.quantities.update((prev) => {
      const next = { ...prev }
      if (value <= 0) delete next[variantId]
      else next[variantId] = value
      return next
    })
  }

  protected applyTemplate(template: Template) {
    this.error.set(null)
    this.quantities.update((prev) => {
      const next = { ...prev }
      for (const r of this.rows()) {
        if (r.category !== template.category || r.stock <= 0) continue
        next[r.variantId] = Math.min(r.stock, (next[r.variantId] ?? 0) + template.perVariant)
      }
      return next
    })
  }

  protected async confirm() {
    const selected = this.selected()
    if (selected.length === 0) return
    this.error.set(null)
    this.pending.set(true)
    const result = await this.api.send('POST', '/api/routes', {
      name: this.routeName(),
      lines: selected.map((r) => ({ variantId: r.variantId, quantity: this.quantities()[r.variantId] })),
    })
    this.pending.set(false)
    if (!result.ok) {
      this.error.set(result.error)
      return
    }
    this.quantities.set({})
    this.routeName.set('')
    this.dispatched.emit()
  }
}
