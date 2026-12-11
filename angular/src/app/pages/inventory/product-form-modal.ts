import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core'
import { NgOptimizedImage } from '@angular/common'
import { LucideLoaderCircle, LucidePlus, LucideTrash2 } from '@lucide/angular'
import { CATEGORIES, PRODUCT_IMAGES, VARIANT_TYPES, type Product } from '../../../domain/products'
import { ApiClient } from '../../core/api-client'
import type { ProductInput } from '../../core/api-types'
import { Modal } from '../../shared/modal'
import { FIELD, LABEL, inputValue } from './form-styles'

type VariantDraft = { key: string; id?: number; label: string; swatch: string; useSwatch: boolean; price: string; initialStock: string }

let counter = 0
const newKey = () => `v${++counter}`

function toDrafts(product: Product | undefined): VariantDraft[] {
  if (!product) return [{ key: newKey(), label: '', swatch: '#2f6b45', useSwatch: true, price: '', initialStock: '0' }]
  return product.variants.map((v) => ({
    key: newKey(),
    id: v.id,
    label: v.label,
    swatch: v.swatch ?? '#2f6b45',
    useSwatch: Boolean(v.swatch),
    price: String(v.price),
    initialStock: String(v.stock),
  }))
}

@Component({
  selector: 'app-product-form-modal',
  imports: [Modal, NgOptimizedImage, LucideLoaderCircle, LucidePlus, LucideTrash2],
  templateUrl: './product-form-modal.html',
})
export class ProductFormModal {
  private readonly api = inject(ApiClient)

  /** Product to edit; omit to create a new one. */
  readonly product = input<Product>()
  readonly closed = output<void>()
  readonly saved = output<void>()

  protected readonly field = FIELD
  protected readonly label = LABEL
  protected readonly value = inputValue
  protected readonly categories = CATEGORIES
  protected readonly variantTypes = VARIANT_TYPES
  protected readonly images = PRODUCT_IMAGES

  protected readonly editing = computed(() => Boolean(this.product()))
  protected readonly code = linkedSignal(() => this.product()?.code ?? '')
  protected readonly name = linkedSignal(() => this.product()?.name ?? '')
  protected readonly brand = linkedSignal(() => this.product()?.brand ?? '')
  protected readonly category = linkedSignal<string>(() => this.product()?.category ?? CATEGORIES[0])
  protected readonly variantType = linkedSignal(() => this.product()?.variantType ?? 'Color')
  protected readonly image = linkedSignal<string | null>(() => this.product()?.image ?? PRODUCT_IMAGES[0])
  protected readonly discount = linkedSignal(() => (this.product()?.discount ? String(this.product()?.discount) : ''))
  protected readonly packSize = linkedSignal(() => String(this.product()?.packSize ?? 12))
  protected readonly boxSize = linkedSignal(() => String(this.product()?.boxSize ?? 144))
  protected readonly variants = linkedSignal(() => toDrafts(this.product()))
  protected readonly error = signal<string | null>(null)
  protected readonly pending = signal(false)

  protected setCode(event: Event) {
    const input = event.target as HTMLInputElement
    input.value = input.value.toUpperCase()
    this.code.set(input.value)
  }

  protected updateVariant(key: string, patch: Partial<VariantDraft>) {
    this.variants.update((list) => list.map((v) => (v.key === key ? { ...v, ...patch } : v)))
  }

  protected removeVariant(key: string) {
    this.variants.update((list) => list.filter((v) => v.key !== key))
  }

  protected addVariant() {
    this.variants.update((list) => [
      ...list,
      {
        key: newKey(),
        label: '',
        swatch: '#b4362f',
        useSwatch: this.variantType() === 'Color',
        price: list.at(-1)?.price ?? '',
        initialStock: '0',
      },
    ])
  }

  protected imageName(src: string) {
    return src.split('/').pop()
  }

  protected async submit(event: Event) {
    event.preventDefault()
    this.error.set(null)
    const input: ProductInput = {
      code: this.code(),
      name: this.name(),
      brand: this.brand(),
      category: this.category(),
      variantType: this.variantType(),
      image: this.image(),
      discount: this.discount() ? Number(this.discount()) : null,
      packSize: Number(this.packSize()),
      boxSize: Number(this.boxSize()),
      variants: this.variants().map((v) => ({
        id: v.id,
        label: v.label,
        swatch: v.useSwatch ? v.swatch : null,
        price: Number(v.price),
        initialStock: v.id ? 0 : Number(v.initialStock || 0),
      })),
    }
    this.pending.set(true)
    const product = this.product()
    const result = product
      ? await this.api.send('PUT', `/api/products/${product.id}`, input)
      : await this.api.send('POST', '/api/products', input)
    this.pending.set(false)
    if (!result.ok) {
      this.error.set(result.error)
      return
    }
    this.saved.emit()
  }
}
