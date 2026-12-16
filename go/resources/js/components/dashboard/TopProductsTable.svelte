<script lang="ts">
    import Icon from '@/components/Icon.svelte';
    import type { TopProduct } from '@/lib/domain/dashboard';
    import { formatPrice, type Category } from '@/lib/domain/products';

    const CATEGORY_STYLES: Record<Category, { badge: string; dot: string }> = {
        Licores: { badge: 'bg-sale/10 text-sale', dot: 'bg-sale' },
        Librería: { badge: 'bg-primary/10 text-primary', dot: 'bg-primary' },
        Mercería: { badge: 'bg-accent/10 text-accent', dot: 'bg-accent' },
        Varios: { badge: 'bg-muted text-muted-foreground', dot: 'bg-muted-foreground' },
    };

    let { products }: { products: TopProduct[] } = $props();
</script>

<section aria-labelledby="top-products-title" class="rounded-2xl border border-border bg-card shadow-sm">
    <header class="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div>
            <h2 id="top-products-title" class="text-base font-semibold text-foreground">Top productos más vendidos</h2>
            <p class="mt-0.5 text-sm text-muted-foreground">Ordenados por total recaudado en el periodo</p>
        </div>
    </header>

    {#if products.length === 0}
        <div class="flex flex-col items-center gap-2 px-5 py-12 text-center">
            <Icon name="chart-column" class="size-8 text-muted-foreground" />
            <p class="text-sm font-medium text-foreground">Aún no hay ventas en este periodo</p>
            <p class="text-sm text-muted-foreground">Prueba con otro rango de fechas.</p>
        </div>
    {:else}
        <div class="overflow-x-auto">
            <table class="w-full min-w-[640px] text-sm">
                <thead>
                    <tr class="text-left text-xs font-medium tracking-wide text-muted-foreground uppercase">
                        <th scope="col" class="w-12 px-5 py-3">#</th>
                        <th scope="col" class="px-3 py-3">Producto</th>
                        <th scope="col" class="px-3 py-3">Categoría</th>
                        <th scope="col" class="px-3 py-3 text-right">Unidades</th>
                        <th scope="col" class="px-5 py-3 text-right">Total recaudado</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-border">
                    {#each products as product, index (product.id ?? product.name)}
                        {@const style = CATEGORY_STYLES[product.category]}
                        <tr class="transition hover:bg-muted/40">
                            <td class="px-5 py-3 font-semibold text-muted-foreground tabular-nums">{index + 1}</td>
                            <td class="px-3 py-3">
                                <div class="flex items-center gap-3">
                                    <span
                                        class="relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg border border-border bg-muted"
                                    >
                                        {#if product.image}
                                            <img
                                                src={product.image}
                                                alt=""
                                                width="40"
                                                height="40"
                                                loading="lazy"
                                                class="size-full object-cover"
                                            />
                                        {:else}
                                            <Icon name="package" class="size-4 text-muted-foreground" />
                                        {/if}
                                    </span>
                                    <span class="font-medium text-foreground">{product.name}</span>
                                </div>
                            </td>
                            <td class="px-3 py-3">
                                <span
                                    class={[
                                        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap',
                                        style.badge,
                                    ]}
                                >
                                    <span class={['size-1.5 rounded-full', style.dot]} aria-hidden="true"></span>
                                    {product.category}
                                </span>
                            </td>
                            <td class="px-3 py-3 text-right text-foreground tabular-nums">{product.units}</td>
                            <td class="px-5 py-3">
                                <div class="flex items-center justify-end gap-3">
                                    <span
                                        class="hidden h-1.5 w-20 overflow-hidden rounded-full bg-muted md:block"
                                        aria-hidden="true"
                                    >
                                        <span
                                            class="block h-full rounded-full bg-primary"
                                            style:width={`${Math.round(product.share * 100)}%`}
                                        ></span>
                                    </span>
                                    <span class="font-semibold text-foreground tabular-nums">
                                        {formatPrice(product.revenue)}
                                    </span>
                                </div>
                            </td>
                        </tr>
                    {/each}
                </tbody>
            </table>
        </div>
    {/if}
</section>
