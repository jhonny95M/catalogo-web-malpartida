<script lang="ts">
    import { Link } from '@inertiajs/svelte';
    import Icon from '@/components/Icon.svelte';
    import { kpis, plural, type DashboardData } from '@/lib/domain/dashboard';
    import { formatPrice } from '@/lib/domain/products';

    let { data }: { data: DashboardData } = $props();

    const k = $derived(kpis(data));
</script>

<section aria-label="Indicadores clave" class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
    <article data-testid="kpi" class="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm">
        <header class="flex items-center justify-between gap-3">
            <h2 class="text-sm font-medium text-muted-foreground">Venta total</h2>
            <span class="grid size-9 place-items-center rounded-xl bg-primary/10 text-primary">
                <Icon name="wallet" class="size-[18px]" />
            </span>
        </header>
        <div class="flex flex-col gap-1">
            <p class="text-3xl font-bold tracking-tight text-foreground tabular-nums">{formatPrice(data.summary.total)}</p>
            {#if k.change !== null}
                <span class="flex items-center gap-1 text-xs text-muted-foreground">
                    <span
                        class={[
                            'inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-semibold',
                            k.change >= 0 ? 'bg-success/10 text-success' : 'bg-sale/10 text-sale',
                        ]}
                    >
                        <Icon name={k.change >= 0 ? 'arrow-up-right' : 'arrow-down-right'} class="size-3.5" />
                        {k.changeLabel}
                    </span>
                    vs. periodo anterior
                </span>
            {:else}
                <span class="text-xs text-muted-foreground">Sin datos del periodo anterior</span>
            {/if}
        </div>
        <div class="flex flex-col gap-2">
            <div
                class="flex h-2 overflow-hidden rounded-full bg-muted"
                role="img"
                aria-label={`${k.cashPct}% en efectivo y ${k.yapePct}% en Yape`}
            >
                <span class="bg-primary" style:width={`${k.cashPct}%`}></span>
                <span class="bg-yape" style:width={`${k.yapePct}%`}></span>
            </div>
            <dl class="flex justify-between gap-2 text-xs">
                <div class="flex items-center gap-1.5">
                    <span class="size-2 rounded-full bg-primary" aria-hidden="true"></span>
                    <dt class="text-muted-foreground">Efectivo</dt>
                    <dd class="font-semibold text-foreground tabular-nums">{k.cashPct}%</dd>
                </div>
                <div class="flex items-center gap-1.5">
                    <span class="size-2 rounded-full bg-yape" aria-hidden="true"></span>
                    <dt class="text-muted-foreground">Yape</dt>
                    <dd class="font-semibold text-foreground tabular-nums">{k.yapePct}%</dd>
                </div>
            </dl>
        </div>
    </article>

    <article data-testid="kpi" class="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm">
        <header class="flex items-center justify-between gap-3">
            <h2 class="text-sm font-medium text-muted-foreground">Descuentos en ruta</h2>
            <span class="grid size-9 place-items-center rounded-xl bg-accent/10 text-accent">
                <Icon name="ticket-percent" class="size-[18px]" />
            </span>
        </header>
        <div class="flex flex-col gap-1">
            <p class="text-3xl font-bold tracking-tight text-foreground tabular-nums">
                {formatPrice(data.discounts.total)}
            </p>
            <p class="text-xs text-muted-foreground">
                {plural(data.discounts.routes, 'ruta cerrada con rebaja', 'rutas cerradas con rebaja')}
            </p>
        </div>
        <p class="mt-auto border-t border-border pt-3 text-xs text-muted-foreground">
            {k.discountPct}% sobre el precio de lista
            {#if data.discounts.surcharges > 0}
                ·
                <span class="font-medium text-success">+{formatPrice(data.discounts.surcharges)} cobrado de más</span>
            {/if}
        </p>
    </article>

    <article data-testid="kpi" class="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm">
        <header class="flex items-center justify-between gap-3">
            <h2 class="text-sm font-medium text-muted-foreground">Productos con bajo stock</h2>
            <span
                class={[
                    'grid size-9 place-items-center rounded-xl',
                    k.alerts > 0 ? 'bg-sale/10 text-sale' : 'bg-primary/10 text-primary',
                ]}
            >
                <Icon name="triangle-alert" class="size-[18px]" />
            </span>
        </header>
        <div class="flex flex-col gap-1">
            <p class="text-3xl font-bold tracking-tight text-foreground tabular-nums">
                {k.alerts}
                <span class="ml-1.5 text-base font-medium text-muted-foreground">alertas</span>
            </p>
            <p class="text-xs text-muted-foreground">
                <span class="font-semibold text-sale">{data.lowStock.out} agotados</span>
                · {data.lowStock.low} con pocas unidades
            </p>
        </div>
        <Link
            href="/inventario"
            class="mt-auto flex items-center gap-1 border-t border-border pt-3 text-xs font-semibold text-primary hover:underline"
        >
            Reponer en inventario
            <Icon name="arrow-right" class="size-3.5" />
        </Link>
    </article>

    <article data-testid="kpi" class="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm">
        <header class="flex items-center justify-between gap-3">
            <h2 class="text-sm font-medium text-muted-foreground">Ticket promedio</h2>
            <span class="grid size-9 place-items-center rounded-xl bg-yape/10 text-yape">
                <Icon name="receipt" class="size-[18px]" />
            </span>
        </header>
        <div class="flex flex-col gap-1">
            <p class="text-3xl font-bold tracking-tight text-foreground tabular-nums">{formatPrice(k.avgTicket)}</p>
            <p class="text-xs text-muted-foreground">
                {plural(data.summary.tickets, 'venta registrada', 'ventas registradas')}
            </p>
        </div>
        <p class="mt-auto border-t border-border pt-3 text-xs text-muted-foreground">
            Incluye POS, catálogo y cierres de ruta
        </p>
    </article>
</section>
