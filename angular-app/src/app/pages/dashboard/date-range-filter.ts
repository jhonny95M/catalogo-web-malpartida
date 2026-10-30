import { Component, computed, inject, input } from '@angular/core'
import { Router, RouterLink } from '@angular/router'
import { LucideCalendarDays } from '@lucide/angular'
import { formatRangeLabel, startOfMonth, todayInLima, type DateRange, type RangeKey } from '../../../domain/date-range'

const OPTIONS: { key: RangeKey; label: string }[] = [
  { key: 'week', label: 'Esta Semana' },
  { key: 'month', label: 'Este Mes' },
  { key: 'custom', label: 'Personalizado' },
]

function queryFor(key: RangeKey): Record<string, string> {
  if (key !== 'custom') return { range: key }
  const today = todayInLima()
  return { range: 'custom', from: startOfMonth(today), to: today }
}

@Component({
  selector: 'app-date-range-filter',
  imports: [RouterLink, LucideCalendarDays],
  template: `
    <section
      aria-label="Filtro de fechas"
      class="flex flex-col gap-4 rounded-2xl border border-border bg-card p-4 shadow-sm md:flex-row md:items-center md:justify-between"
    >
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center">
        <nav aria-label="Periodo" class="inline-flex w-full rounded-xl bg-muted p-1 sm:w-auto">
          @for (option of options; track option.key) {
            <a
              routerLink="/dashboard"
              [queryParams]="option.query"
              [attr.aria-current]="option.key === range().key ? 'page' : null"
              class="flex-1 whitespace-nowrap rounded-lg px-4 py-2 text-center text-sm font-semibold transition sm:flex-none"
              [class]="option.key === range().key ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'"
            >
              {{ option.label }}
            </a>
          }
        </nav>
        <p class="flex items-center gap-2 text-sm text-muted-foreground">
          <svg lucideCalendarDays class="size-4" aria-hidden="true"></svg>
          <span class="font-medium text-foreground">{{ label() }}</span>
        </p>
      </div>

      @if (range().key === 'custom') {
        <form (submit)="apply($event)" class="flex flex-wrap items-end gap-3">
          <label class="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Desde
            <input
              type="date"
              name="from"
              [value]="range().from"
              [max]="range().to"
              class="h-10 rounded-lg border border-input bg-background px-3 text-sm text-foreground"
            />
          </label>
          <label class="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Hasta
            <input
              type="date"
              name="to"
              [value]="range().to"
              class="h-10 rounded-lg border border-input bg-background px-3 text-sm text-foreground"
            />
          </label>
          <button
            type="submit"
            class="h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90"
          >
            Aplicar
          </button>
        </form>
      }
    </section>
  `,
})
export class DateRangeFilter {
  private readonly router = inject(Router)

  readonly range = input.required<DateRange>()

  protected readonly options = OPTIONS.map((o) => ({ ...o, query: queryFor(o.key) }))
  protected readonly label = computed(() => formatRangeLabel(this.range().from, this.range().to))

  /** Same contract as the Next.js GET form: the server validates and clamps from/to. */
  protected apply(event: Event) {
    event.preventDefault()
    const form = event.target as HTMLFormElement
    const value = (name: string) => (form.elements.namedItem(name) as HTMLInputElement).value
    this.router.navigate(['/dashboard'], { queryParams: { range: 'custom', from: value('from'), to: value('to') } })
  }
}
