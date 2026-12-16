<script lang="ts">
    import { compactSoles, niceTicks, type SeriesPoint } from '@/lib/domain/dashboard';
    import { formatPrice } from '@/lib/domain/products';

    /** Stacked cash/Yape bar chart built with HTML/CSS, like the Angular app: no charting dependency. */
    let { data }: { data: SeriesPoint[] } = $props();

    let active = $state<number | null>(null);
    const ticks = $derived(niceTicks(Math.max(0, ...data.map((p) => p.cash + p.yape))));
    const top = $derived(ticks.at(-1) ?? 1);
    const ariaLabel = $derived(
        `Gráfico de ventas. ${data.map((p) => `${p.label}: ${formatPrice(p.cash + p.yape)}`).join(', ')}`,
    );
</script>

<div class="flex min-h-72 w-full flex-1" role="img" aria-label={ariaLabel}>
    <div
        class="flex w-16 shrink-0 flex-col-reverse justify-between pr-2 pb-7 text-right text-xs text-muted-foreground"
        aria-hidden="true"
    >
        {#each ticks as tick (tick)}
            <span class="leading-none">{compactSoles(tick)}</span>
        {/each}
    </div>
    <div class="relative flex min-w-0 flex-1 flex-col">
        <div class="relative flex-1">
            {#each ticks as tick (tick)}
                <span
                    class="absolute inset-x-0 border-t border-border"
                    style:bottom={`${(tick / top) * 100}%`}
                    aria-hidden="true"
                ></span>
            {/each}
            <div class="absolute inset-0 flex items-end gap-2">
                {#each data as point, i (point.key)}
                    <div
                        data-testid="bar"
                        role="presentation"
                        class="relative flex h-full flex-1 cursor-default flex-col justify-end rounded-t-md hover:bg-muted/60"
                        onmouseenter={() => (active = i)}
                        onmouseleave={() => (active = null)}
                    >
                        <span
                            class="mx-auto flex w-full max-w-14 flex-col justify-end"
                            style:height={`${((point.cash + point.yape) / top) * 100}%`}
                        >
                            <span class="rounded-t-md bg-yape" style:flex-grow={point.yape}></span>
                            <span class="bg-primary" style:flex-grow={point.cash}></span>
                        </span>
                        {#if active === i}
                            <div
                                class="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 min-w-44 -translate-x-1/2 rounded-xl border border-border bg-popover p-3 text-xs text-popover-foreground shadow-lg"
                            >
                                <p class="mb-2 font-semibold capitalize">{point.label}</p>
                                <dl class="flex flex-col gap-1">
                                    <div class="flex justify-between gap-4">
                                        <dt class="flex items-center gap-1.5 text-muted-foreground">
                                            <span class="size-2 rounded-sm bg-primary" aria-hidden="true"></span>Efectivo
                                        </dt>
                                        <dd class="tabular-nums">{formatPrice(point.cash)}</dd>
                                    </div>
                                    <div class="flex justify-between gap-4">
                                        <dt class="flex items-center gap-1.5 text-muted-foreground">
                                            <span class="size-2 rounded-sm bg-yape" aria-hidden="true"></span>Yape
                                        </dt>
                                        <dd class="tabular-nums">{formatPrice(point.yape)}</dd>
                                    </div>
                                    <div class="mt-1 flex justify-between gap-4 border-t border-border pt-1.5 font-semibold">
                                        <dt>Total</dt>
                                        <dd class="tabular-nums">{formatPrice(point.cash + point.yape)}</dd>
                                    </div>
                                </dl>
                            </div>
                        {/if}
                    </div>
                {/each}
            </div>
        </div>
        <div class="flex h-7 items-end gap-2 text-xs text-muted-foreground" aria-hidden="true">
            {#each data as point (point.key)}
                <span class="flex-1 truncate text-center">{point.label}</span>
            {/each}
        </div>
    </div>
</div>
