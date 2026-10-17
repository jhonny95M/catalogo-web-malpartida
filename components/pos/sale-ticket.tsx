'use client'

import { useEffect, useRef } from 'react'
import { CheckCircle2, Printer } from 'lucide-react'
import type { SaleTicket } from '@/app/actions/sales'
import { STORE, formatPrice } from '@/lib/products'

export function SaleTicketDialog({ ticket, onClose }: { ticket: SaleTicket; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    ref.current?.showModal()
  }, [])

  const date = new Date(ticket.createdAt)

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="ticket-title"
      className="m-auto w-[min(92vw,380px)] rounded-2xl bg-card p-0 text-foreground shadow-2xl backdrop:bg-foreground/50 print:m-0 print:w-full print:max-w-none print:rounded-none print:shadow-none"
    >
      <div className="flex items-center gap-2 border-b border-border px-5 py-4 print:hidden">
        <CheckCircle2 className="size-5 text-primary" aria-hidden="true" />
        <p className="font-bold">Venta registrada · stock actualizado</p>
      </div>

      <div className="px-6 py-5 font-mono text-xs leading-relaxed">
        <div className="text-center">
          <h2 id="ticket-title" className="text-base font-bold">
            {STORE.name}
          </h2>
          <p>{STORE.legalName}</p>
          <p>RUC {STORE.ruc}</p>
          <p>{STORE.address}</p>
          <p className="mt-2 font-bold">BOLETA DE VENTA SIMPLE</p>
          <p>N° B001-{String(ticket.id).padStart(6, '0')}</p>
        </div>
        <div className="my-3 border-t border-dashed border-foreground/40" />
        <p>Fecha: {date.toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' })}</p>
        <p>Cliente: {ticket.customerName || 'Clientes varios'}</p>
        {ticket.customerDoc && (
          <p>
            {ticket.customerDoc.length === 11 ? 'RUC' : 'DNI'}: {ticket.customerDoc}
          </p>
        )}
        <div className="my-3 border-t border-dashed border-foreground/40" />
        <ul className="space-y-1.5">
          {ticket.items.map((item, i) => (
            <li key={i}>
              <p>
                {item.productName} ({item.variantLabel})
              </p>
              <p className="flex justify-between">
                <span>
                  {item.quantity} x {item.unit} @ {formatPrice(item.unitPrice)}
                </span>
                <span>{formatPrice(item.subtotal)}</span>
              </p>
            </li>
          ))}
        </ul>
        <div className="my-3 border-t border-dashed border-foreground/40" />
        <p className="flex justify-between text-sm font-bold">
          <span>TOTAL</span>
          <span>{formatPrice(ticket.total)}</span>
        </p>
        <p>Pago: {ticket.paymentMethod}</p>
        <p className="mt-3 text-center">¡Gracias por su compra!</p>
      </div>

      <div className="flex gap-2 border-t border-border p-4 print:hidden">
        <button
          type="button"
          onClick={() => ref.current?.close()}
          className="h-11 flex-1 rounded-xl border border-border text-sm font-bold hover:bg-muted"
        >
          Nueva venta
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-bold text-primary-foreground hover:brightness-110"
        >
          <Printer className="size-4" aria-hidden="true" />
          Imprimir
        </button>
      </div>
    </dialog>
  )
}
