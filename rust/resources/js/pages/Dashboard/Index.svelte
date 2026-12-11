<script module lang="ts">
    export { default as layout } from '@/layouts/AppLayout.svelte';
</script>

<script lang="ts">
    import PageHeader from '@/components/PageHeader.svelte';
    import DateRangeFilter from '@/components/dashboard/DateRangeFilter.svelte';
    import KpiCards from '@/components/dashboard/KpiCards.svelte';
    import LowStockList from '@/components/dashboard/LowStockList.svelte';
    import SalesChart from '@/components/dashboard/SalesChart.svelte';
    import TopProductsTable from '@/components/dashboard/TopProductsTable.svelte';
    import { bestPeriod, CHART_TITLES, type DashboardData } from '@/lib/domain/dashboard';
    import type { DateRange } from '@/lib/domain/date-range';
    import { formatPrice } from '@/lib/domain/products';

    /** The server resolves and validates the range (Lima time zone) from the URL query. */
    let { range, data }: { range: DateRange; data: DashboardData } = $props();

    const best = $derived(bestPeriod(data.series));
</script>

<PageHeader
    eyebrow="Administración"
    title="Dashboard de ventas"
    description="Ventas de tienda, POS y rutas en un solo lugar. Montos en soles, hora de Lima."
/>

<main class="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 lg:px-6">
    <DateRangeFilter {range} />
    <KpiCards {data} />
    <div class="grid gap-6 xl:grid-cols-3">
        <section
            aria-labelledby="sales-chart-title"
            class="flex flex-col gap-5 rounded-2xl border border-border bg-card p-5 shadow-sm xl:col-span-2"
        >
            <header class="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h2 id="sales-chart-title" class="text-base font-semibold text-foreground">
                        {CHART_TITLES[range.bucket]}
                    </h2>
                    <p class="mt-0.5 text-sm text-muted-foreground">
                        {formatPrice(data.summary.total)} en el periodo
                        {#if best}
                            · mejor: <span class="font-medium text-foreground capitalize">{best.label}</span>
                        {/if}
                    </p>
                </div>
                <ul class="flex items-center gap-4 text-xs text-muted-foreground" aria-label="Leyenda">
                    <li class="flex items-center gap-1.5">
                        <span class="size-2.5 rounded-sm bg-primary" aria-hidden="true"></span>Efectivo
                    </li>
                    <li class="flex items-center gap-1.5">
                        <span class="size-2.5 rounded-sm bg-yape" aria-hidden="true"></span>Yape
                    </li>
                </ul>
            </header>
            <SalesChart data={data.series} />
        </section>
        <LowStockList lowStock={data.lowStock} />
    </div>
    <TopProductsTable products={data.topProducts} />
</main>
