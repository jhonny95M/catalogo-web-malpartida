import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core'
import { LucideArrowRight, LucideLoaderCircle } from '@lucide/angular'
import { availableUnits, unitFactor, type Product, type SaleUnit } from '../../../domain/products'
import { ApiClient } from '../../core/api-client'
import { Modal } from '../../shared/modal'
import { FIELD, LABEL, inputValue } from './form-styles'

@Component({
  selector: 'app-stock-entry-modal',
  imports: [Modal, LucideArrowRight, LucideLoaderCircle],
  template: `
    <app-modal
      title="Entrada de mercadería"
      description="Ingresa compras al almacén. Se convierten automáticamente a unidades base."
      (closed)="closed.emit()"
    >
      <form (submit)="submit($event)" class="flex flex-col gap-4 p-5">
        <div>
          <label for="e-variant" [class]="label">Producto y variante</label>
          <select id="e-variant" (change)="variantId.set(+value($event))" [class]="field">
            @for (p of products(); track p.id) {
              <optgroup [label]="p.code + ' · ' + p.name">
                @for (v of p.variants; track v.id) {
                  <option [value]="v.id" [selected]="v.id === variantId()">{{ p.name }} — {{ v.label }} (stock: {{ v.stock }})</option>
                }
              </optgroup>
            }
          </select>
        </div>

        <fieldset>
          <legend [class]="label">Ingresar por</legend>
          <div class="grid grid-cols-3 gap-2">
            @for (u of units(); track u) {
              <label
                class="flex h-12 cursor-pointer flex-col items-center justify-center rounded-lg border-2 text-sm font-bold leading-tight transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/30"
                [class]="activeUnit() === u ? 'border-primary bg-primary/10 text-primary' : 'border-border text-foreground'"
              >
                <input type="radio" name="unit" [value]="u" [checked]="activeUnit() === u" (change)="unit.set(u)" class="sr-only" />
                {{ u }}
                @if (product(); as p) {
                  @if (u !== 'Unidad') {
                    <span class="text-[11px] font-medium opacity-75">x{{ factor(p, u) }} u.</span>
                  }
                }
              </label>
            }
          </div>
        </fieldset>

        <div class="grid gap-3 sm:grid-cols-[140px_1fr]">
          <div>
            <label for="e-qty" [class]="label">Cantidad</label>
            <input id="e-qty" type="number" min="1" max="100000" required [value]="quantity()" (input)="quantity.set(value($event))" [class]="field" />
          </div>
          <div>
            <label for="e-note" [class]="label">Nota / proveedor (opcional)</label>
            <input
              id="e-note"
              maxlength="140"
              [value]="note()"
              (input)="note.set(value($event))"
              placeholder="Factura F001-2345, Distribuidora Junín"
              [class]="field"
            />
          </div>
        </div>

        @if (variant(); as v) {
          <div data-testid="entry-preview" class="flex items-center justify-between rounded-xl bg-secondary px-4 py-3 text-sm">
            <span class="text-muted-foreground">Stock actual <strong class="tabular-nums text-foreground">{{ v.stock }}</strong></span>
            <span class="font-bold tabular-nums text-success">+{{ baseUnits() }} u.</span>
            <svg lucideArrowRight class="size-4 text-muted-foreground" aria-hidden="true"></svg>
            <span class="text-muted-foreground">Nuevo <strong class="tabular-nums text-foreground">{{ v.stock + baseUnits() }}</strong></span>
          </div>
        }

        @if (error(); as message) {
          <p role="alert" class="rounded-lg bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">{{ message }}</p>
        }

        <div class="flex justify-end gap-2 border-t border-border pt-4">
          <button type="button" (click)="closed.emit()" class="h-10 rounded-lg border border-border px-4 text-sm font-semibold hover:bg-muted">
            Cancelar
          </button>
          <button
            type="submit"
            [disabled]="pending() || !variantId() || !(qty() > 0)"
            class="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground hover:brightness-110 disabled:opacity-60"
          >
            @if (pending()) {
              <svg lucideLoaderCircle class="size-4 animate-spin" aria-hidden="true"></svg>
            }
            Registrar entrada
          </button>
        </div>
      </form>
    </app-modal>
  `,
})
export class StockEntryModal {
  private readonly api = inject(ApiClient)

  readonly products = input.required<Product[]>()
  readonly defaultVariantId = input<number>()
  readonly closed = output<void>()
  readonly saved = output<void>()

  protected readonly field = FIELD
  protected readonly label = LABEL
  protected readonly value = inputValue
  protected readonly factor = unitFactor

  protected readonly variantId = linkedSignal<number | undefined>(
    () => this.defaultVariantId() ?? this.products().flatMap((p) => p.variants)[0]?.id,
  )
  protected readonly unit = signal<SaleUnit>('Unidad')
  protected readonly quantity = signal('1')
  protected readonly note = signal('')
  protected readonly error = signal<string | null>(null)
  protected readonly pending = signal(false)

  protected readonly product = computed(() => this.products().find((p) => p.variants.some((v) => v.id === this.variantId())))
  protected readonly variant = computed(() => this.product()?.variants.find((v) => v.id === this.variantId()))
  protected readonly units = computed(() => {
    const product = this.product()
    return product ? availableUnits(product) : (['Unidad'] as SaleUnit[])
  })
  protected readonly activeUnit = computed(() => (this.units().includes(this.unit()) ? this.unit() : 'Unidad'))
  protected readonly qty = computed(() => Number.parseInt(this.quantity(), 10))
  protected readonly baseUnits = computed(() => {
    const product = this.product()
    return product && this.qty() > 0 ? unitFactor(product, this.activeUnit()) * this.qty() : 0
  })

  protected async submit(event: Event) {
    event.preventDefault()
    const variantId = this.variantId()
    if (!variantId) return
    this.error.set(null)
    this.pending.set(true)
    const result = await this.api.send('POST', '/api/stock-entries', {
      variantId,
      unit: this.activeUnit(),
      quantity: this.qty(),
      note: this.note(),
    })
    this.pending.set(false)
    if (!result.ok) {
      this.error.set(result.error)
      return
    }
    this.saved.emit()
  }
}
