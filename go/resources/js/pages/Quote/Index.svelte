<script module lang="ts">
    export { default as layout } from '@/layouts/AppLayout.svelte';
</script>

<script lang="ts">
    import { Link } from '@inertiajs/svelte';
    import Icon from '@/components/Icon.svelte';
    import PageHeader from '@/components/PageHeader.svelte';
    import QuantityStepper from '@/components/QuantityStepper.svelte';
    import { cart } from '@/lib/cart.svelte';
    import { cartTotals, maxQuantity, resolveLines, type ResolvedLine } from '@/lib/domain/cart';
    import { availableUnits, formatPrice, unitLabel, type Product, type SaleUnit } from '@/lib/domain/products';
    import { buildWhatsAppMessage, downloadQuotePdf, whatsappUrl } from '@/lib/domain/quote';

    let { products }: { products: Product[] } = $props();

    const resolved = $derived(resolveLines([...cart.lines], products));
    const totals = $derived(cartTotals(resolved));
    const baseUnits = $derived(resolved.reduce((sum, l) => sum + l.baseUnits, 0));
    const empty = $derived(resolved.length === 0);
    const whatsappHref = $derived(whatsappUrl(buildWhatsAppMessage(resolved, totals.total)));
    let downloading = $state(false);

    function maxFor(line: ResolvedLine) {
        return maxQuantity([...cart.lines], products, line.variantId, line.unit);
    }

    function unitButtonLabel(line: ResolvedLine, unit: SaleUnit) {
        if (unit === 'Unidad') return 'Und.';
        return unit === 'Paquete' ? `Paq. x${line.product.packSize}` : `Caja x${line.product.boxSize}`;
    }

    async function download() {
        downloading = true;
        try {
            await downloadQuotePdf(resolved, totals.total);
        } finally {
            downloading = false;
        }
    }
</script>

<PageHeader
    eyebrow="Vista cliente"
    title="Cotizador y carrito"
    description="Ajusta cantidades por unidad, paquete o caja. Envía tu pedido por WhatsApp o descarga la cotización en PDF."
>
    {#snippet actions()}
        {#if !empty}
            <button
                type="button"
                onclick={() => cart.clear()}
                class="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium text-foreground hover:bg-muted"
            >
                <Icon name="trash-2" class="size-4" />
                Vaciar
            </button>
        {/if}
    {/snippet}
</PageHeader>

<main class="mx-auto grid max-w-7xl gap-4 px-4 py-5 lg:grid-cols-[1fr_360px] lg:px-6">
    {#if empty}
        <section class="flex flex-col items-center gap-3 rounded-xl bg-card px-6 py-16 text-center lg:col-span-2">
            <span class="grid size-14 place-items-center rounded-full bg-primary/10 text-primary">
                <Icon name="shopping-bag" class="size-7" />
            </span>
            <h2 class="text-lg font-bold text-foreground">Tu cotización está vacía</h2>
            <p class="max-w-sm text-sm text-muted-foreground">Agrega productos desde el catálogo para armar tu pedido.</p>
            <Link
                href="/"
                class="mt-2 inline-flex h-10 items-center rounded-full bg-foreground px-5 text-sm font-bold text-background hover:bg-primary"
            >
                Ir al catálogo
            </Link>
        </section>
    {:else}
        <section aria-labelledby="items-title" class="overflow-hidden rounded-xl bg-card">
            <h2 id="items-title" class="sr-only">Productos en la cotización</h2>
            <div
                class="hidden grid-cols-[1fr_150px_130px_110px_40px] gap-3 border-b border-border bg-secondary px-4 py-2.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase md:grid"
            >
                <span>Producto</span>
                <span>Presentación</span>
                <span>Cantidad</span>
                <span class="text-right">Subtotal</span>
                <span class="sr-only">Quitar</span>
            </div>
            <ul class="divide-y divide-border">
                {#each resolved as line (line.key)}
                    <li
                        class="grid grid-cols-[64px_1fr] gap-3 px-4 py-4 md:grid-cols-[1fr_150px_130px_110px_40px] md:items-center"
                    >
                        <div class="contents md:flex md:items-center md:gap-3">
                            <div class="relative size-16 shrink-0 overflow-hidden rounded-lg border border-border bg-card">
                                <img
                                    src={line.product.image || '/placeholder.svg'}
                                    alt=""
                                    width="64"
                                    height="64"
                                    loading="lazy"
                                    class="size-full object-cover"
                                />
                            </div>
                            <div class="min-w-0">
                                <p class="text-[11px] tracking-wide text-muted-foreground uppercase">{line.product.brand}</p>
                                <p class="text-sm leading-snug font-bold text-pretty text-foreground">{line.product.name}</p>
                                <p class="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                                    {#if line.variant.swatch}
                                        <span
                                            class="size-3 rounded-full border border-black/15"
                                            style:background-color={line.variant.swatch}
                                            aria-hidden="true"
                                        ></span>
                                    {/if}
                                    {line.product.variantType}: {line.variant.label} · {formatPrice(line.unitPrice)} c/u
                                </p>
                            </div>
                        </div>

                        <div class="col-span-2 flex flex-wrap items-center justify-between gap-3 md:contents">
                            <div class="flex gap-1" role="group" aria-label={`Presentación de ${line.product.name}`}>
                                {#each availableUnits(line.product) as unit (unit)}
                                    <button
                                        type="button"
                                        onclick={() => cart.changeUnit(products, line.variantId, line.unit, unit)}
                                        aria-pressed={unit === line.unit}
                                        title={unitLabel(line.product, unit)}
                                        class={[
                                            'rounded-md border px-2 py-1 text-xs font-medium transition',
                                            unit === line.unit
                                                ? 'border-primary bg-primary text-primary-foreground'
                                                : 'border-border text-foreground hover:border-primary/40',
                                        ]}
                                    >
                                        {unitButtonLabel(line, unit)}
                                    </button>
                                {/each}
                            </div>
                            <QuantityStepper
                                value={line.quantity}
                                max={maxFor(line)}
                                label={line.product.name}
                                onchange={(quantity) => cart.setQuantity(line.variantId, line.unit, quantity)}
                            />
                            <p class="text-right text-base font-bold text-foreground tabular-nums">
                                {formatPrice(line.subtotal)}
                            </p>
                            <button
                                type="button"
                                onclick={() => cart.setQuantity(line.variantId, line.unit, 0)}
                                class="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive"
                                aria-label={`Quitar ${line.product.name}`}
                            >
                                <Icon name="trash-2" class="size-4" />
                            </button>
                        </div>
                    </li>
                {/each}
            </ul>
        </section>

        <aside aria-labelledby="summary-title" class="h-fit rounded-xl bg-card p-5 lg:sticky lg:top-5">
            <h2 id="summary-title" class="text-lg font-bold text-foreground">Resumen de cotización</h2>
            <dl class="mt-4 space-y-2 text-sm">
                <div class="flex justify-between text-muted-foreground">
                    <dt>Productos distintos</dt>
                    <dd class="tabular-nums">{resolved.length}</dd>
                </div>
                <div class="flex justify-between text-muted-foreground">
                    <dt>Ítems (presentaciones)</dt>
                    <dd class="tabular-nums">{totals.count}</dd>
                </div>
                <div class="flex justify-between text-muted-foreground">
                    <dt>Unidades base</dt>
                    <dd class="tabular-nums">{baseUnits}</dd>
                </div>
                <div class="flex items-baseline justify-between border-t border-border pt-3">
                    <dt class="font-bold text-foreground">Total</dt>
                    <dd data-testid="quote-total" class="text-2xl font-extrabold text-foreground tabular-nums">
                        {formatPrice(totals.total)}
                    </dd>
                </div>
            </dl>
            <p class="mt-1 text-xs text-muted-foreground">Precios incluyen IGV. Sujeto a disponibilidad de stock.</p>

            <div class="mt-5 flex flex-col gap-2">
                <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    class="flex h-12 items-center justify-center gap-2 rounded-xl bg-whatsapp text-sm font-bold text-white transition hover:brightness-95"
                >
                    <Icon name="message-circle" class="size-5" />
                    Enviar a WhatsApp
                </a>
                <button
                    type="button"
                    onclick={download}
                    disabled={downloading}
                    class="flex h-12 items-center justify-center gap-2 rounded-xl border-2 border-foreground text-sm font-bold text-foreground transition hover:bg-foreground hover:text-background disabled:opacity-60"
                >
                    {#if downloading}
                        <Icon name="loader-circle" class="size-5 animate-spin" />
                    {:else}
                        <Icon name="file-down" class="size-5" />
                    {/if}
                    Descargar Cotización (PDF)
                </button>
                <Link href="/" class="mt-1 text-center text-sm font-medium text-primary hover:underline">Seguir comprando</Link>
            </div>
        </aside>
    {/if}
</main>
