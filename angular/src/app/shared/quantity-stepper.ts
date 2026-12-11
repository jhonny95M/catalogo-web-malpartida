import { Component, computed, input, output } from '@angular/core'
import { LucideMinus, LucidePlus } from '@lucide/angular'

/**
 * Controlled quantity input: emits the requested quantity and lets the parent decide the value
 * (it may clamp or reject it), so it intentionally uses input + output instead of model().
 */
@Component({
  selector: 'app-quantity-stepper',
  imports: [LucideMinus, LucidePlus],
  host: { class: 'inline-flex items-center rounded-lg border border-border bg-card' },
  template: `
    <button
      type="button"
      (click)="quantityChange.emit(value() - 1)"
      class="grid place-items-center rounded-l-lg text-foreground hover:bg-muted"
      [class]="box()"
      [attr.aria-label]="'Disminuir cantidad de ' + label()"
    >
      <svg lucideMinus class="size-4" aria-hidden="true"></svg>
    </button>
    <input
      type="number"
      inputmode="numeric"
      min="0"
      [max]="max()"
      [value]="value()"
      (input)="onInput($event)"
      [attr.aria-label]="'Cantidad de ' + label()"
      class="h-8 w-11 bg-transparent text-center text-sm font-bold tabular-nums text-foreground outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
    />
    <button
      type="button"
      (click)="quantityChange.emit(value() + 1)"
      [disabled]="value() >= max()"
      class="grid place-items-center rounded-r-lg text-foreground hover:bg-muted disabled:opacity-30"
      [class]="box()"
      [attr.aria-label]="'Aumentar cantidad de ' + label()"
    >
      <svg lucidePlus class="size-4" aria-hidden="true"></svg>
    </button>
  `,
})
export class QuantityStepper {
  readonly value = input.required<number>()
  readonly max = input.required<number>()
  readonly label = input.required<string>()
  readonly size = input<'sm' | 'md'>('md')
  readonly quantityChange = output<number>()

  protected readonly box = computed(() => (this.size() === 'sm' ? 'size-8' : 'size-9'))

  protected onInput(event: Event) {
    const next = Number.parseInt((event.target as HTMLInputElement).value, 10)
    if (!Number.isNaN(next)) this.quantityChange.emit(Math.min(this.max(), Math.max(0, next)))
  }
}
