import { Component, input, output } from '@angular/core'
import { CATEGORIES, type Category } from '../../../domain/products'

@Component({
  selector: 'app-filter-sidebar',
  host: { class: 'hidden w-64 shrink-0 self-start rounded-xl bg-card p-5 lg:sticky lg:top-36 lg:block' },
  template: `
    <aside>
      <h2 class="text-lg font-bold text-foreground">{{ category() === 'Todos' ? 'Catálogo' : category() }}</h2>
      <p class="mt-1 text-xs text-muted-foreground">Resultados ({{ total() }})</p>

      <div class="mt-5 border-t border-border pt-4">
        <h3 class="mb-2.5 text-sm font-bold text-foreground">Categoría</h3>
        <div class="flex flex-wrap gap-2">
          @for (option of options; track option) {
            <button
              type="button"
              (click)="categoryChange.emit(option)"
              [attr.aria-pressed]="category() === option"
              class="rounded-md border px-2.5 py-1 text-sm transition"
              [class]="
                category() === option
                  ? 'border-primary bg-primary/10 font-semibold text-primary'
                  : 'border-border bg-secondary text-foreground hover:border-primary/40'
              "
            >
              {{ option }}
            </button>
          }
        </div>
      </div>

      <div class="mt-5 border-t border-border pt-4">
        <h3 class="mb-2.5 text-sm font-bold text-foreground">Disponibilidad</h3>
        <label class="flex cursor-pointer items-center gap-2 text-sm text-foreground">
          <input
            type="checkbox"
            [checked]="onlyInStock()"
            (change)="onlyInStockChange.emit($any($event.target).checked)"
            class="size-4 accent-primary"
          />
          Solo productos con stock
        </label>
      </div>

      <div class="mt-5 border-t border-border pt-4">
        <h3 class="mb-2.5 text-sm font-bold text-foreground">Promociones</h3>
        <label class="flex cursor-pointer items-center gap-2 text-sm text-foreground">
          <input
            type="checkbox"
            [checked]="onlyDeals()"
            (change)="onlyDealsChange.emit($any($event.target).checked)"
            class="size-4 accent-primary"
          />
          Solo con descuento
        </label>
      </div>
    </aside>
  `,
})
export class FilterSidebar {
  readonly category = input.required<Category | 'Todos'>()
  readonly onlyInStock = input.required<boolean>()
  readonly onlyDeals = input.required<boolean>()
  readonly total = input.required<number>()
  readonly categoryChange = output<Category | 'Todos'>()
  readonly onlyInStockChange = output<boolean>()
  readonly onlyDealsChange = output<boolean>()

  protected readonly options: (Category | 'Todos')[] = ['Todos', ...CATEGORIES]
}
