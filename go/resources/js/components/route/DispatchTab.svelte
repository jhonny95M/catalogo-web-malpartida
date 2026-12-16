<script lang="ts">
    import Icon from '@/components/Icon.svelte';
    import { send } from '@/lib/api';
    import { formatPrice, type Product } from '@/lib/domain/products';
    import BigStepper from './BigStepper.svelte';
    import {
        applyTemplate,
        dispatchPayload,
        dispatchRows,
        dispatchSummary,
        filterRows,
        setQuantity,
        TEMPLATES,
        type ActiveRoute,
        type Quantities,
        type Template,
    } from './route-page';

    let {
        products,
        activeRoute,
        ondispatched,
        ongotoclosing,
    }: {
        products: Product[];
        activeRoute: ActiveRoute | null;
        ondispatched: () => void;
        ongotoclosing: () => void;
    } = $props();

    let query = $state('');
    let quantities = $state<Quantities>({});
    let routeName = $state('');
    let error = $state<string | null>(null);
    let pending = $state(false);

    const rows = $derived(dispatchRows(products));
    const visible = $derived(filterRows(rows, query));
    const summary = $derived(dispatchSummary(rows, quantities));

    function setQty(variantId: number, value: number) {
        error = null;
        quantities = setQuantity(quantities, variantId, value);
    }

    function useTemplate(template: Template) {
        error = null;
        quantities = applyTemplate(quantities, rows, template);
    }

    async function confirm() {
        if (summary.selected.length === 0) return;
        error = null;
        pending = true;
        const result = await send('POST', '/api/routes', dispatchPayload(routeName, summary.selected, quantities));
        pending = false;
        if (!result.ok) {
            error = result.error;
            return;
        }
        quantities = {};
        routeName = '';
        ondispatched();
    }
</script>

{#if activeRoute}
    <div class="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
        <span class="grid size-16 place-items-center rounded-full bg-accent/15 text-accent">
            <Icon name="truck" class="size-8" />
        </span>
        <div>
            <h2 class="text-xl font-bold text-foreground">{activeRoute.name} está en la calle</h2>
            <p class="mt-1 text-pretty text-muted-foreground">
                Cierra la ruta activa en la noche antes de preparar una nueva salida.
            </p>
        </div>
        <button
            type="button"
            onclick={ongotoclosing}
            class="flex h-14 items-center gap-2 rounded-2xl bg-primary px-6 text-base font-bold text-primary-foreground active:scale-[0.98]"
        >
            Ir al cierre nocturno
            <Icon name="arrow-right" class="size-5" />
        </button>
    </div>
{:else}
    <div class="flex flex-1 flex-col pb-44 lg:pb-28">
        <div class="flex flex-col gap-3 px-4 pt-4">
            <label class="relative block">
                <span class="sr-only">Buscar producto</span>
                <Icon
                    name="search"
                    class="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground"
                />
                <input
                    type="search"
                    bind:value={query}
                    placeholder="Buscar producto, color o marca"
                    class="h-14 w-full rounded-2xl border border-input bg-card pr-12 pl-12 text-base text-foreground outline-none placeholder:text-muted-foreground focus:border-primary"
                />
                {#if query}
                    <button
                        type="button"
                        onclick={() => (query = '')}
                        class="absolute top-1/2 right-2 grid size-10 -translate-y-1/2 place-items-center rounded-xl text-muted-foreground"
                        aria-label="Limpiar búsqueda"
                    >
                        <Icon name="x" class="size-5" />
                    </button>
                {/if}
            </label>

            <div>
                <h2 class="mb-2 text-sm font-bold tracking-wider text-muted-foreground uppercase">Plantillas de ruta</h2>
                <div class="grid grid-cols-2 gap-2">
                    {#each TEMPLATES as t (t.name)}
                        <button
                            type="button"
                            onclick={() => useTemplate(t)}
                            class="flex h-16 flex-col items-start justify-center rounded-2xl border border-border bg-card px-4 text-left active:scale-[0.98]"
                        >
                            <span class="flex items-center gap-1.5 text-base font-bold text-foreground">
                                <Icon name="package-plus" class="size-4 text-primary" />
                                {t.name}
                            </span>
                            <span class="text-xs text-muted-foreground">+{t.perVariant} de cada variante</span>
                        </button>
                    {/each}
                </div>
            </div>
        </div>

        <ul class="mt-4 flex flex-col divide-y divide-border border-y border-border bg-card">
            {#each visible as r (r.variantId)}
                {@const qty = quantities[r.variantId] ?? 0}
                <li class={['flex items-center gap-3 px-4 py-3', qty > 0 && 'bg-primary/5']}>
                    <div class="min-w-0 flex-1">
                        <p class="truncate text-base font-semibold text-foreground">{r.productName}</p>
                        <p class="truncate text-sm text-muted-foreground">{r.variantLabel} · {formatPrice(r.price)}</p>
                        <p
                            class={[
                                'text-xs font-medium',
                                r.stock === 0 ? 'text-destructive' : 'text-muted-foreground',
                            ]}
                        >
                            Almacén: {r.stock - qty} u.
                        </p>
                    </div>
                    <BigStepper
                        value={qty}
                        max={r.stock}
                        label={`${r.productName} ${r.variantLabel}`}
                        onchange={(value) => setQty(r.variantId, value)}
                    />
                </li>
            {:else}
                <li class="px-4 py-10 text-center text-muted-foreground">No hay productos para “{query}”.</li>
            {/each}
        </ul>

        <div
            class="fixed inset-x-0 bottom-16 z-30 border-t border-border bg-background/95 px-4 pt-3 pb-3 backdrop-blur lg:bottom-0 lg:pl-28"
        >
            <div class="mx-auto flex max-w-2xl flex-col gap-2">
                {#if error}
                    <p role="alert" class="rounded-xl bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
                        {error}
                    </p>
                {/if}
                {#if summary.selected.length > 0}
                    <input
                        bind:value={routeName}
                        placeholder="Nombre de la ruta (opcional, ej: Ruta Belén)"
                        aria-label="Nombre de la ruta"
                        maxlength="60"
                        class="h-12 w-full rounded-xl border border-input bg-card px-4 text-base text-foreground outline-none placeholder:text-muted-foreground focus:border-primary"
                    />
                {/if}
                <button
                    type="button"
                    onclick={confirm}
                    disabled={summary.selected.length === 0 || pending}
                    class="flex h-16 w-full items-center justify-between gap-3 rounded-2xl bg-primary px-5 text-primary-foreground active:scale-[0.99] disabled:opacity-50"
                >
                    <span class="flex items-center gap-2 text-lg font-bold">
                        {#if pending}
                            <Icon name="loader-circle" class="size-5 animate-spin" />
                        {:else}
                            <Icon name="truck" class="size-5" />
                        {/if}
                        Confirmar Salida a Ruta
                    </span>
                    <span class="text-right text-sm leading-tight font-semibold tabular-nums">
                        {summary.totalUnits} u.
                        <br />
                        <span class="font-normal opacity-80">{formatPrice(summary.totalValue)}</span>
                    </span>
                </button>
            </div>
        </div>
    </div>
{/if}
