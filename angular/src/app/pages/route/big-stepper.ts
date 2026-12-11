import { Component, input, output } from '@angular/core'
import { LucideMinus, LucidePlus } from '@lucide/angular'

/** Large touch-friendly stepper; emits values already clamped to 0..max. */
@Component({
  selector: 'app-big-stepper',
  imports: [LucideMinus, LucidePlus],
  host: { class: 'flex items-center gap-1.5' },
  template: `
    <button
      type="button"
      (click)="emit(value() - 1)"
      [disabled]="value() <= 0"
      class="grid size-12 place-items-center rounded-2xl bg-muted text-foreground active:scale-95 disabled:opacity-40"
      [attr.aria-label]="'Quitar una unidad de ' + label()"
    >
      <svg lucideMinus class="size-5" aria-hidden="true"></svg>
    </button>
    <input
      type="number"
      inputmode="numeric"
      min="0"
      [max]="max()"
      [value]="value()"
      (focus)="$any($event.target).select()"
      (input)="onInput($event)"
      [attr.aria-label]="'Cantidad de ' + label()"
      class="h-12 w-14 rounded-2xl border border-input bg-background text-center text-lg font-bold tabular-nums text-foreground outline-none focus:border-primary [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
    />
    <button
      type="button"
      (click)="emit(value() + 1)"
      [disabled]="value() >= max()"
      class="grid size-12 place-items-center rounded-2xl bg-primary text-primary-foreground active:scale-95 disabled:opacity-40"
      [attr.aria-label]="'Agregar una unidad de ' + label()"
    >
      <svg lucidePlus class="size-5" aria-hidden="true"></svg>
    </button>
  `,
})
export class BigStepper {
  readonly value = input.required<number>()
  readonly max = input.required<number>()
  readonly label = input.required<string>()
  readonly valueChange = output<number>()

  protected emit(next: number) {
    this.valueChange.emit(Math.min(this.max(), Math.max(0, next)))
  }

  protected onInput(event: Event) {
    const next = Number.parseInt((event.target as HTMLInputElement).value, 10)
    this.emit(Number.isNaN(next) ? 0 : next)
  }
}
