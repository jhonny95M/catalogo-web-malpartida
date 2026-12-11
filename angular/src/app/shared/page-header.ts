import { Component, input } from '@angular/core'

/** Page title band. Project action buttons with the `actions` attribute. */
@Component({
  selector: 'app-page-header',
  host: { class: 'block border-b border-border bg-card' },
  template: `
    <header class="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-4 px-4 py-5 lg:px-6">
      <div>
        <p class="text-xs font-bold uppercase tracking-widest text-accent">{{ eyebrow() }}</p>
        <h1 class="mt-0.5 text-balance text-2xl font-extrabold tracking-tight text-foreground lg:text-3xl">{{ title() }}</h1>
        @if (description()) {
          <p class="mt-1 max-w-2xl text-pretty text-sm text-muted-foreground">{{ description() }}</p>
        }
      </div>
      <div class="flex flex-wrap items-center gap-2 empty:hidden"><ng-content select="[actions]" /></div>
    </header>
  `,
})
export class PageHeader {
  readonly eyebrow = input.required<string>()
  readonly title = input.required<string>()
  readonly description = input<string>()
}
