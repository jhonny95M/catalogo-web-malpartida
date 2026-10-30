import { Component, inject } from '@angular/core'
import { LucideMoon, LucideSun } from '@lucide/angular'
import { ThemeService } from '../core/theme.service'

@Component({
  selector: 'app-theme-toggle',
  imports: [LucideMoon, LucideSun],
  template: `
    <button
      type="button"
      (click)="theme.toggle()"
      class="grid size-12 shrink-0 place-items-center rounded-2xl border border-border bg-card text-foreground active:scale-95"
      aria-label="Cambiar entre modo claro y oscuro"
    >
      <svg lucideSun class="hidden size-5 dark:block" aria-hidden="true"></svg>
      <svg lucideMoon class="size-5 dark:hidden" aria-hidden="true"></svg>
    </button>
  `,
})
export class ThemeToggle {
  protected readonly theme = inject(ThemeService)
}
