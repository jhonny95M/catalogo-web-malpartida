import { Component, input, output } from '@angular/core'
import { NgOptimizedImage } from '@angular/common'
import { LucideLayoutGrid } from '@lucide/angular'
import { CATEGORIES, CATEGORY_IMAGES, type Category } from '../../../domain/products'

@Component({
  selector: 'app-category-tiles',
  imports: [NgOptimizedImage, LucideLayoutGrid],
  template: `
    <nav aria-label="Categorías" class="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]">
      <ul class="flex gap-3 sm:gap-5">
        @for (option of options; track option) {
          <li>
            <button
              type="button"
              (click)="categoryChange.emit(option)"
              [attr.aria-pressed]="option === category()"
              class="group flex w-20 flex-col items-center gap-1.5 sm:w-28"
            >
              <span
                class="relative grid size-20 place-items-center overflow-hidden rounded-xl border-2 bg-card transition sm:size-28"
                [class]="option === category() ? 'border-primary' : 'border-border group-hover:border-primary/40'"
              >
                @if (option === 'Todos') {
                  <svg lucideLayoutGrid class="size-8 text-primary" aria-hidden="true"></svg>
                } @else {
                  <img [ngSrc]="images[option]" alt="" width="112" height="112" class="size-full object-cover" />
                }
              </span>
              <span class="text-xs sm:text-sm" [class]="option === category() ? 'font-bold text-primary' : 'text-foreground'">
                {{ option }}
              </span>
            </button>
          </li>
        }
      </ul>
    </nav>
  `,
})
export class CategoryTiles {
  readonly category = input.required<Category | 'Todos'>()
  readonly categoryChange = output<Category | 'Todos'>()

  protected readonly options: (Category | 'Todos')[] = ['Todos', ...CATEGORIES]
  protected readonly images = CATEGORY_IMAGES
}
