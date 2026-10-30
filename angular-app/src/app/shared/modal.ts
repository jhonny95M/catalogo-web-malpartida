import { Component, ElementRef, afterNextRender, input, output, viewChild } from '@angular/core'
import { LucideX } from '@lucide/angular'

let nextId = 0

/** Native modal dialog, opened on render. Emits `closed` when dismissed (close button, Esc or code). */
@Component({
  selector: 'app-modal',
  imports: [LucideX],
  template: `
    <dialog
      #dialog
      (close)="closed.emit()"
      [attr.aria-labelledby]="titleId"
      class="m-auto max-h-[92dvh] w-[min(94vw,640px)] overflow-hidden rounded-2xl bg-card p-0 text-foreground shadow-2xl backdrop:bg-foreground/50"
      [class]="dialogClass()"
    >
      <div class="flex max-h-[92dvh] flex-col">
        <div class="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div>
            <h2 [id]="titleId" class="text-lg font-bold">{{ title() }}</h2>
            @if (description()) {
              <p class="mt-0.5 text-sm text-muted-foreground">{{ description() }}</p>
            }
          </div>
          <button
            type="button"
            (click)="close()"
            class="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted"
            aria-label="Cerrar"
          >
            <svg lucideX class="size-4" aria-hidden="true"></svg>
          </button>
        </div>
        <div class="overflow-y-auto"><ng-content /></div>
      </div>
    </dialog>
  `,
})
export class Modal {
  readonly title = input.required<string>()
  readonly description = input<string>()
  readonly dialogClass = input('')
  readonly closed = output<void>()

  protected readonly titleId = `modal-title-${nextId++}`
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog')

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal())
  }

  close() {
    this.dialog().nativeElement.close()
  }
}
