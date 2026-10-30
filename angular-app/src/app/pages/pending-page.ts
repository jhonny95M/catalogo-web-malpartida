import { Component, inject } from '@angular/core'
import { ActivatedRoute } from '@angular/router'
import { PageHeader } from '../shared/page-header'
import { ThemeToggle } from '../layout/theme-toggle'

/** Temporary placeholder for pages not migrated yet. Removed once T8 lands. */
@Component({
  selector: 'app-pending-page',
  imports: [PageHeader, ThemeToggle],
  template: `
    <app-page-header eyebrow="En migración" [title]="title" description="Esta página aún se está migrando a Angular 22.">
      <app-theme-toggle actions />
    </app-page-header>
  `,
})
export class PendingPage {
  protected readonly title = inject(ActivatedRoute).snapshot.title ?? ''
}
