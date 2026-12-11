<script lang="ts">
    import Icon from '@/components/Icon.svelte';
    import { formatPrice } from '@/lib/domain/products';
    import { formatDifference } from '@/lib/domain/route-closing';
    import RouteClosingForm from './RouteClosingForm.svelte';
    import type { ActiveRoute, RouteClosing } from './route-page';

    let {
        activeRoute,
        onclosed,
        ongotodispatch,
    }: { activeRoute: ActiveRoute | null; onclosed: () => void; ongotodispatch: () => void } = $props();

    let result = $state<RouteClosing | null>(null);
    const difference = $derived(
        result ? formatDifference(Math.round((result.total - result.systemTotal) * 100) / 100) : '',
    );

    function closed(closing: RouteClosing) {
        result = closing;
        onclosed();
    }

    function newRoute() {
        result = null;
        ongotodispatch();
    }
</script>

{#if result}
    <div class="flex flex-1 flex-col items-center justify-center gap-5 px-6 py-12 text-center">
        <span class="grid size-16 place-items-center rounded-full bg-success/15 text-success">
            <Icon name="circle-check" class="size-9" />
        </span>
        <div>
            <h2 class="text-2xl font-extrabold text-foreground">Ruta cerrada</h2>
            <p class="mt-1 text-muted-foreground">
                {result.saleId ? `Venta #${result.saleId} registrada` : 'No hubo ventas en esta ruta.'}
            </p>
        </div>
        <dl class="grid w-full max-w-sm grid-cols-3 gap-2">
            <div class="rounded-2xl bg-card p-3 ring-1 ring-border">
                <dt class="text-xs text-muted-foreground">Vendido</dt>
                <dd class="text-xl font-bold text-foreground tabular-nums">{result.unitsSold}</dd>
            </div>
            <div class="rounded-2xl bg-card p-3 ring-1 ring-border">
                <dt class="text-xs text-muted-foreground">Al almacén</dt>
                <dd class="text-xl font-bold text-foreground tabular-nums">{result.unitsReturned}</dd>
            </div>
            <div class="rounded-2xl bg-card p-3 ring-1 ring-border">
                <dt class="text-xs text-muted-foreground">Total</dt>
                <dd class="text-xl font-bold text-foreground tabular-nums">{formatPrice(result.total)}</dd>
            </div>
        </dl>
        {#if result.saleId}
            <dl class="w-full max-w-sm divide-y divide-border rounded-2xl bg-card text-sm ring-1 ring-border">
                <div class="flex justify-between px-4 py-2.5">
                    <dt class="text-muted-foreground">Efectivo</dt>
                    <dd class="font-bold text-foreground tabular-nums">{formatPrice(result.cashAmount)}</dd>
                </div>
                <div class="flex justify-between px-4 py-2.5">
                    <dt class="text-muted-foreground">Yape</dt>
                    <dd class="font-bold text-foreground tabular-nums">{formatPrice(result.yapeAmount)}</dd>
                </div>
                <div class="flex justify-between px-4 py-2.5">
                    <dt class="text-muted-foreground">Diferencia vs. sistema</dt>
                    <dd class="font-bold text-foreground tabular-nums">{difference}</dd>
                </div>
            </dl>
        {/if}
        <button
            type="button"
            onclick={newRoute}
            class="h-14 w-full max-w-sm rounded-2xl bg-primary text-base font-bold text-primary-foreground active:scale-[0.98]"
        >
            Preparar nueva salida
        </button>
    </div>
{:else if activeRoute}
    {#key activeRoute.id}
        <RouteClosingForm route={activeRoute} onclosed={closed} />
    {/key}
{:else}
    <div class="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
        <span class="grid size-16 place-items-center rounded-full bg-muted text-muted-foreground">
            <Icon name="sunrise" class="size-8" />
        </span>
        <div>
            <h2 class="text-xl font-bold text-foreground">No hay ruta activa</h2>
            <p class="mt-1 text-pretty text-muted-foreground">
                Registra la salida de almacén en la mañana para poder cerrarla aquí.
            </p>
        </div>
        <button
            type="button"
            onclick={ongotodispatch}
            class="h-14 rounded-2xl bg-primary px-6 text-base font-bold text-primary-foreground active:scale-[0.98]"
        >
            Preparar salida
        </button>
    </div>
{/if}
