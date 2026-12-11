<script module lang="ts">
    export { default as layout } from '@/layouts/AppLayout.svelte';
</script>

<script lang="ts">
    import CatalogHeader from '@/components/catalog/CatalogHeader.svelte';
    import CategoryTiles from '@/components/catalog/CategoryTiles.svelte';
    import FilterSidebar from '@/components/catalog/FilterSidebar.svelte';
    import ProductCard from '@/components/catalog/ProductCard.svelte';
    import PromoBanner from '@/components/catalog/PromoBanner.svelte';
    import WhatsAppOrderBar from '@/components/catalog/WhatsAppOrderBar.svelte';
    import Icon from '@/components/Icon.svelte';
    import { cart } from '@/lib/cart.svelte';
    import { cartTotals, maxQuantity, resolveLines } from '@/lib/domain/cart';
    import { filterCatalog, type SortOption } from '@/lib/domain/catalog';
    import type { Category, Product } from '@/lib/domain/products';

    let { products }: { products: Product[] } = $props();

    let query = $state('');
    let category = $state<Category | 'Todos'>('Todos');
    let onlyInStock = $state(false);
    let onlyDeals = $state(false);
    let sort = $state<SortOption>('recomendados');

    const filtered = $derived(filterCatalog(products, { query, category, onlyInStock, onlyDeals, sort }));
    const resolved = $derived(resolveLines([...cart.lines], products));
    const totals = $derived(cartTotals(resolved));

    const quantityOf = (variantId: number) =>
        cart.lines.find((l) => l.variantId === variantId && l.unit === 'Unidad')?.quantity ?? 0;
    const maxOf = (variantId: number) => maxQuantity([...cart.lines], products, variantId, 'Unidad');

    function changeQuantity({ variantId, delta }: { variantId: number; delta: number }) {
        const next = Math.min(maxOf(variantId), Math.max(0, quantityOf(variantId) + delta));
        cart.setQuantity(variantId, 'Unidad', next);
    }
</script>

<CatalogHeader bind:query cartCount={totals.count} />

<main class="mx-auto max-w-7xl px-4 pt-4 pb-36 lg:pb-32">
    <PromoBanner />

    <div class="mt-4 rounded-xl bg-card px-4 py-4">
        <CategoryTiles bind:category />
    </div>

    <div class="mt-4 flex gap-4">
        <FilterSidebar bind:category bind:onlyInStock bind:onlyDeals total={filtered.length} />

        <div class="min-w-0 flex-1">
            <div class="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-card px-4 py-3">
                <label class="flex flex-col text-xs text-muted-foreground">
                    Ordenar por:
                    <select
                        bind:value={sort}
                        class="mt-0.5 cursor-pointer bg-transparent pr-2 text-sm font-semibold text-foreground outline-none"
                    >
                        <option value="recomendados">Recomendados</option>
                        <option value="menor">Precio: menor a mayor</option>
                        <option value="mayor">Precio: mayor a menor</option>
                    </select>
                </label>

                <div class="flex gap-2 lg:hidden">
                    <button
                        type="button"
                        onclick={() => (onlyInStock = !onlyInStock)}
                        aria-pressed={onlyInStock}
                        class={[
                            'rounded-full border px-3 py-1 text-xs font-medium',
                            onlyInStock ? 'border-primary bg-primary/10 text-primary' : 'border-border text-foreground',
                        ]}
                    >
                        Con stock
                    </button>
                    <button
                        type="button"
                        onclick={() => (onlyDeals = !onlyDeals)}
                        aria-pressed={onlyDeals}
                        class={[
                            'rounded-full border px-3 py-1 text-xs font-medium',
                            onlyDeals ? 'border-primary bg-primary/10 text-primary' : 'border-border text-foreground',
                        ]}
                    >
                        Ofertas
                    </button>
                </div>

                <p class="w-full text-xs text-muted-foreground sm:w-auto lg:hidden" aria-live="polite">
                    {filtered.length}
                    {filtered.length === 1 ? 'resultado' : 'resultados'}
                </p>
            </div>

            {#if filtered.length > 0}
                <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
                    {#each filtered as product (product.id)}
                        <ProductCard {product} {quantityOf} {maxOf} onchange={changeQuantity} />
                    {/each}
                </div>
            {:else}
                <div class="flex flex-col items-center gap-2 rounded-xl bg-card py-16 text-center">
                    <Icon name="package-search" class="size-10 text-muted-foreground" />
                    <p class="font-semibold text-foreground">No encontramos productos</p>
                    <p class="text-sm text-muted-foreground">Prueba con otra palabra o categoría.</p>
                </div>
            {/if}
        </div>
    </div>
</main>

<WhatsAppOrderBar lines={resolved} count={totals.count} total={totals.total} />
