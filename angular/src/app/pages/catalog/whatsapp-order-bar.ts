import { Component, computed, input } from '@angular/core'
import { RouterLink } from '@angular/router'
import { LucideChevronRight, LucideMessageCircle } from '@lucide/angular'
import type { ResolvedLine } from '../../../domain/cart'
import { formatPrice } from '../../../domain/products'
import { buildWhatsAppMessage, whatsappUrl } from '../../../domain/quote'

@Component({
  selector: 'app-whatsapp-order-bar',
  imports: [RouterLink, LucideChevronRight, LucideMessageCircle],
  host: {
    'data-testid': 'order-bar',
    class:
      'pointer-events-none fixed inset-x-0 bottom-16 z-30 block bg-gradient-to-t from-background via-background/90 to-transparent px-3 pb-3 pt-6 lg:bottom-0 lg:left-24 lg:pb-5',
  },
  template: `
    <div class="pointer-events-auto mx-auto flex max-w-2xl items-center gap-2 rounded-2xl bg-card p-2 shadow-lg ring-1 ring-border">
      <a routerLink="/carrito" class="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-1 transition hover:bg-muted">
        <span
          class="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-bold tabular-nums text-primary"
        >
          {{ count() }}
        </span>
        <span class="flex min-w-0 flex-col leading-tight">
          <span class="truncate text-xs text-muted-foreground">{{ summary() }}</span>
          <span class="text-base font-bold tabular-nums text-foreground">{{ formattedTotal() }}</span>
        </span>
        <svg lucideChevronRight class="ml-auto size-4 shrink-0 text-muted-foreground" aria-hidden="true"></svg>
      </a>
      @if (empty()) {
        <span
          aria-disabled="true"
          class="flex h-12 shrink-0 cursor-not-allowed items-center gap-2 rounded-xl bg-muted px-4 text-sm font-bold text-muted-foreground"
        >
          <svg lucideMessageCircle class="size-5" aria-hidden="true"></svg>
          Pedir por WhatsApp
        </span>
      } @else {
        <a
          [href]="href()"
          target="_blank"
          rel="noopener noreferrer"
          class="flex h-12 shrink-0 items-center gap-2 rounded-xl bg-whatsapp px-4 text-sm font-bold text-white transition hover:brightness-95 active:scale-[0.99]"
        >
          <svg lucideMessageCircle class="size-5" aria-hidden="true"></svg>
          Pedir por WhatsApp
        </a>
      }
    </div>
  `,
})
export class WhatsAppOrderBar {
  readonly lines = input.required<ResolvedLine[]>()
  readonly count = input.required<number>()
  readonly total = input.required<number>()

  protected readonly empty = computed(() => this.count() === 0)
  protected readonly formattedTotal = computed(() => formatPrice(this.total()))
  protected readonly href = computed(() => whatsappUrl(buildWhatsAppMessage(this.lines(), this.total())))
  protected readonly summary = computed(() => {
    if (this.empty()) return 'Tu pedido está vacío'
    const n = this.lines().length
    return `${n} ${n === 1 ? 'producto' : 'productos'} · Ver cotización`
  })
}
