<script lang="ts">
    import { onMount } from 'svelte';
    import Icon from '@/components/Icon.svelte';
    import { STORE, formatPrice } from '@/lib/domain/products';
    import { customerDocLabel, ticketDate, ticketNumber, type SaleTicket } from '@/lib/domain/sale';

    /** Printable receipt of a registered sale, opened as a modal on mount. */
    let { ticket, onclose }: { ticket: SaleTicket; onclose: () => void } = $props();

    let dialog: HTMLDialogElement;

    onMount(() => dialog.showModal());
</script>

<dialog
    bind:this={dialog}
    onclose={onclose}
    aria-labelledby="ticket-title"
    class="m-auto w-[min(92vw,380px)] rounded-2xl bg-card p-0 text-foreground shadow-2xl backdrop:bg-foreground/50 print:m-0 print:w-full print:max-w-none print:rounded-none print:shadow-none"
>
    <div class="flex items-center gap-2 border-b border-border px-5 py-4 print:hidden">
        <Icon name="circle-check" class="size-5 text-primary" />
        <p class="font-bold">Venta registrada · stock actualizado</p>
    </div>

    <div class="px-6 py-5 font-mono text-xs leading-relaxed">
        <div class="text-center">
            <h2 id="ticket-title" class="text-base font-bold">{STORE.name}</h2>
            <p>{STORE.legalName}</p>
            <p>RUC {STORE.ruc}</p>
            <p>{STORE.address}</p>
            <p class="mt-2 font-bold">BOLETA DE VENTA SIMPLE</p>
            <p>N° B001-{ticketNumber(ticket.id)}</p>
        </div>
        <div class="my-3 border-t border-dashed border-foreground/40"></div>
        <p>Fecha: {ticketDate(ticket.createdAt)}</p>
        <p>Cliente: {ticket.customerName || 'Clientes varios'}</p>
        {#if ticket.customerDoc}
            <p>{customerDocLabel(ticket.customerDoc)}: {ticket.customerDoc}</p>
        {/if}
        <div class="my-3 border-t border-dashed border-foreground/40"></div>
        <ul class="space-y-1.5">
            {#each ticket.items as item, index (index)}
                <li>
                    <p>{item.productName} ({item.variantLabel})</p>
                    <p class="flex justify-between">
                        <span>{item.quantity} x {item.unit} @ {formatPrice(item.unitPrice)}</span>
                        <span>{formatPrice(item.subtotal)}</span>
                    </p>
                </li>
            {/each}
        </ul>
        <div class="my-3 border-t border-dashed border-foreground/40"></div>
        <p class="flex justify-between text-sm font-bold">
            <span>TOTAL</span>
            <span>{formatPrice(ticket.total)}</span>
        </p>
        <p>Pago: {ticket.paymentMethod}</p>
        <p class="mt-3 text-center">¡Gracias por su compra!</p>
    </div>

    <div class="flex gap-2 border-t border-border p-4 print:hidden">
        <button
            type="button"
            onclick={() => dialog.close()}
            class="h-11 flex-1 rounded-xl border border-border text-sm font-bold hover:bg-muted"
        >
            Nueva venta
        </button>
        <button
            type="button"
            onclick={() => window.print()}
            class="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-bold text-primary-foreground hover:brightness-110"
        >
            <Icon name="printer" class="size-4" />
            Imprimir
        </button>
    </div>
</dialog>
