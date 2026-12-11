import { Component, ElementRef, afterNextRender, computed, input, output, viewChild } from '@angular/core'
import { LucideCircleCheck, LucidePrinter } from '@lucide/angular'
import { STORE, formatPrice } from '../../../domain/products'
import type { SaleTicket } from '../../core/api-types'

@Component({
  selector: 'app-sale-ticket-dialog',
  imports: [LucideCircleCheck, LucidePrinter],
  template: `
    <dialog
      #dialog
      (close)="closed.emit()"
      aria-labelledby="ticket-title"
      class="m-auto w-[min(92vw,380px)] rounded-2xl bg-card p-0 text-foreground shadow-2xl backdrop:bg-foreground/50 print:m-0 print:w-full print:max-w-none print:rounded-none print:shadow-none"
    >
      <div class="flex items-center gap-2 border-b border-border px-5 py-4 print:hidden">
        <svg lucideCircleCheck class="size-5 text-primary" aria-hidden="true"></svg>
        <p class="font-bold">Venta registrada · stock actualizado</p>
      </div>

      <div class="px-6 py-5 font-mono text-xs leading-relaxed">
        <div class="text-center">
          <h2 id="ticket-title" class="text-base font-bold">{{ store.name }}</h2>
          <p>{{ store.legalName }}</p>
          <p>RUC {{ store.ruc }}</p>
          <p>{{ store.address }}</p>
          <p class="mt-2 font-bold">BOLETA DE VENTA SIMPLE</p>
          <p>N° B001-{{ number() }}</p>
        </div>
        <div class="my-3 border-t border-dashed border-foreground/40"></div>
        <p>Fecha: {{ date() }}</p>
        <p>Cliente: {{ ticket().customerName || 'Clientes varios' }}</p>
        @if (ticket().customerDoc; as doc) {
          <p>{{ doc.length === 11 ? 'RUC' : 'DNI' }}: {{ doc }}</p>
        }
        <div class="my-3 border-t border-dashed border-foreground/40"></div>
        <ul class="space-y-1.5">
          @for (item of ticket().items; track $index) {
            <li>
              <p>{{ item.productName }} ({{ item.variantLabel }})</p>
              <p class="flex justify-between">
                <span>{{ item.quantity }} x {{ item.unit }} &#64; {{ formatPrice(item.unitPrice) }}</span>
                <span>{{ formatPrice(item.subtotal) }}</span>
              </p>
            </li>
          }
        </ul>
        <div class="my-3 border-t border-dashed border-foreground/40"></div>
        <p class="flex justify-between text-sm font-bold">
          <span>TOTAL</span>
          <span>{{ formatPrice(ticket().total) }}</span>
        </p>
        <p>Pago: {{ ticket().paymentMethod }}</p>
        <p class="mt-3 text-center">¡Gracias por su compra!</p>
      </div>

      <div class="flex gap-2 border-t border-border p-4 print:hidden">
        <button type="button" (click)="close()" class="h-11 flex-1 rounded-xl border border-border text-sm font-bold hover:bg-muted">
          Nueva venta
        </button>
        <button
          type="button"
          (click)="print()"
          class="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-bold text-primary-foreground hover:brightness-110"
        >
          <svg lucidePrinter class="size-4" aria-hidden="true"></svg>
          Imprimir
        </button>
      </div>
    </dialog>
  `,
})
export class SaleTicketDialog {
  readonly ticket = input.required<SaleTicket>()
  readonly closed = output<void>()

  protected readonly store = STORE
  protected readonly formatPrice = formatPrice
  protected readonly number = computed(() => String(this.ticket().id).padStart(6, '0'))
  protected readonly date = computed(() =>
    new Date(this.ticket().createdAt).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' }),
  )

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog')

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal())
  }

  protected close() {
    this.dialog().nativeElement.close()
  }

  protected print() {
    window.print()
  }
}
