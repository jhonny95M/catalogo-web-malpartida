<script lang="ts">
    import { Link } from '@inertiajs/svelte';
    import Icon from '@/components/Icon.svelte';
    import StockBadge from '@/components/StockBadge.svelte';
    import type { DashboardData } from '@/lib/domain/dashboard';
    import { getStockStatus } from '@/lib/domain/products';

    const VISIBLE = 7;

    let { lowStock }: { lowStock: DashboardData['lowStock'] } = $props();

    const visible = $derived(lowStock.items.slice(0, VISIBLE));
    const hidden = $derived(lowStock.items.length - visible.length);
</script>

<section
    aria-labelledby="low-stock-title"
    class="flex h-full flex-col gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm"
>
    <header class="flex items-center justify-between gap-3">
        <div>
            <h2 id="low-stock-title" class="text-base font-semibold text-foreground">Alertas de stock</h2>
            <p class="mt-0.5 text-sm text-muted-foreground">Variantes con 10 unidades o menos</p>
        </div>
        <Link href="/inventario" class="text-sm font-semibold text-primary hover:underline">Ver todo</Link>
    </header>

    {#if visible.length === 0}
        <div class="flex flex-1 flex-col items-center justify-center gap-2 py-8 text-center">
            <Icon name="package-check" class="size-8 text-success" />
            <p class="text-sm font-medium text-foreground">Todo el inventario está en buen nivel</p>
        </div>
    {:else}
        <ul class="flex flex-col divide-y divide-border">
            {#each visible as item (item.variantId)}
                <li class="flex items-center justify-between gap-3 py-2.5">
                    <div class="min-w-0">
                        <p class="truncate text-sm font-medium text-foreground">{item.name}</p>
                        <p class="truncate text-xs text-muted-foreground">{item.label}</p>
                    </div>
                    <div class="flex shrink-0 items-center gap-2">
                        <span class="text-sm font-semibold text-foreground tabular-nums">{item.stock} u.</span>
                        <StockBadge status={getStockStatus(item.stock)} />
                    </div>
                </li>
            {/each}
        </ul>
    {/if}

    {#if hidden > 0}
        <p class="text-xs text-muted-foreground">+{hidden} variantes más con stock bajo</p>
    {/if}
</section>
