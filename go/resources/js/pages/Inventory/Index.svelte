<script module lang="ts">
    export { default as layout } from '@/layouts/AppLayout.svelte';
</script>

<script lang="ts">
    import { router } from '@inertiajs/svelte';
    import Icon from '@/components/Icon.svelte';
    import PageHeader from '@/components/PageHeader.svelte';
    import StockBadge from '@/components/StockBadge.svelte';
    import ProductFormModal from '@/components/inventory/ProductFormModal.svelte';
    import StatIcon from '@/components/inventory/StatIcon.svelte';
    import StockEntryModal from '@/components/inventory/StockEntryModal.svelte';
    import { equivalent, filterInventory, inventoryStats } from '@/lib/domain/inventory';
    import { CATEGORIES, formatPrice, getStockStatus, type Category, type Product } from '@/lib/domain/products';

    type ModalState = { type: 'create' } | { type: 'edit'; product: Product } | { type: 'entry'; variantId?: number };

    let { products }: { products: Product[] } = $props();

    let query = $state('');
    let category = $state<Category | 'Todos'>('Todos');
    let onlyLow = $state(false);
    let modal = $state<ModalState | null>(null);

    const stats = $derived(inventoryStats(products));
    const filtered = $derived(filterInventory(products, { query, category, onlyLow }));

    function edit(productId: number) {
        const product = products.find((p) => p.id === productId);
        if (product) modal = { type: 'edit', product };
    }

    function saved() {
        modal = null;
        router.reload({ only: ['products'] });
    }
</script>

<PageHeader
    eyebrow="Vista administrador"
    title="Inventario y stock"
    description="Stock base en unidades con su equivalente en paquetes y cajas. Registra productos y entradas de mercadería."
>
    {#snippet actions()}
        <button
            type="button"
            onclick={() => (modal = { type: 'entry' })}
            class="inline-flex h-10 items-center gap-2 rounded-lg border-2 border-foreground px-4 text-sm font-bold text-foreground hover:bg-foreground hover:text-background"
        >
            <Icon name="package-plus" class="size-4" />
            Entrada de mercadería
        </button>
        <button
            type="button"
            onclick={() => (modal = { type: 'create' })}
            class="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground hover:brightness-110"
        >
            <Icon name="plus" class="size-4" />
            Nuevo producto
        </button>
    {/snippet}
</PageHeader>

<main class="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-5 lg:px-6">
    <section aria-label="Resumen" class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {#each stats as s (s.key)}
            <div data-testid="stat" class="flex items-center gap-3 rounded-xl bg-card p-4">
                <span
                    class={[
                        'grid size-10 shrink-0 place-items-center rounded-lg',
                        s.alert ? 'bg-warning/30 text-warning-foreground' : 'bg-primary/10 text-primary',
                    ]}
                >
                    <StatIcon stat={s.key} class="size-5" />
                </span>
                <div class="min-w-0">
                    <p class="truncate text-xs text-muted-foreground">{s.label}</p>
                    <p class="truncate text-lg font-extrabold text-foreground tabular-nums">{s.value}</p>
                </div>
            </div>
        {/each}
    </section>

    <section aria-label="Tabla de inventario" class="overflow-hidden rounded-xl bg-card">
        <div class="flex flex-wrap items-center gap-2 border-b border-border p-3">
            <div class="relative min-w-56 flex-1">
                <Icon
                    name="search"
                    class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <label for="inv-search" class="sr-only">Buscar en inventario</label>
                <input
                    id="inv-search"
                    type="search"
                    bind:value={query}
                    placeholder="Buscar código, nombre, marca o atributo…"
                    class="h-10 w-full rounded-lg border border-border bg-card pr-3 pl-9 text-sm outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
                />
            </div>
            <label for="inv-cat" class="sr-only">Categoría</label>
            <select
                id="inv-cat"
                bind:value={category}
                class="h-10 rounded-lg border border-border bg-card px-3 text-sm outline-none focus-visible:border-primary"
            >
                <option value="Todos">Todas las categorías</option>
                {#each CATEGORIES as c (c)}
                    <option value={c}>{c}</option>
                {/each}
            </select>
            <label class="flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-border px-3 text-sm">
                <input id="inv-low" type="checkbox" bind:checked={onlyLow} class="size-4 accent-primary" />
                Solo por reponer
            </label>
        </div>

        <div class="overflow-x-auto">
            <table class="w-full min-w-[960px] text-sm [&_td]:whitespace-nowrap [&_th]:whitespace-nowrap">
                <thead class="bg-secondary text-left text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    <tr>
                        <th scope="col" class="px-4 py-2.5">Código</th>
                        <th scope="col" class="px-4 py-2.5">Nombre</th>
                        <th scope="col" class="px-4 py-2.5">Atributo</th>
                        <th scope="col" class="px-4 py-2.5 text-right">Precio u.</th>
                        <th scope="col" class="px-4 py-2.5 text-right">Stock base (u.)</th>
                        <th scope="col" class="px-4 py-2.5 text-right">Paquetes</th>
                        <th scope="col" class="px-4 py-2.5 text-right">Cajas</th>
                        <th scope="col" class="px-4 py-2.5">Estado</th>
                        <th scope="col" class="px-4 py-2.5 text-right"><span class="sr-only">Acciones</span></th>
                    </tr>
                </thead>
                <tbody>
                    {#each filtered as product (product.id)}
                        {#each product.variants as variant, index (variant.id)}
                            {@const first = index === 0}
                            <tr
                                data-testid="variant-row"
                                class={['hover:bg-secondary/60', first ? 'border-t border-border' : '']}
                            >
                                {#if first}
                                    <td
                                        rowspan={product.variants.length}
                                        class="px-4 py-3 align-top font-mono text-xs text-muted-foreground"
                                    >
                                        {product.code}
                                    </td>
                                    <td rowspan={product.variants.length} class="px-4 py-3 align-top [white-space:normal]">
                                        <div class="flex items-center gap-3">
                                            <div
                                                class="relative size-10 shrink-0 overflow-hidden rounded-md border border-border"
                                            >
                                                <img
                                                    src={product.image || '/placeholder.svg'}
                                                    alt=""
                                                    width="40"
                                                    height="40"
                                                    loading="lazy"
                                                    class="size-full object-cover"
                                                />
                                            </div>
                                            <div class="min-w-0">
                                                <p class="font-bold text-foreground">{product.name}</p>
                                                <p class="text-xs text-muted-foreground">
                                                    {product.brand} · {product.category} · Paq. x{product.packSize} · Caja
                                                    x{product.boxSize}
                                                </p>
                                            </div>
                                        </div>
                                    </td>
                                {/if}
                                <td class="px-4 py-2.5">
                                    <span class="inline-flex items-center gap-1.5">
                                        {#if variant.swatch}
                                            <span
                                                class="size-3 rounded-full border border-black/15"
                                                style:background-color={variant.swatch}
                                                aria-hidden="true"
                                            ></span>
                                        {/if}
                                        <span class="text-xs text-muted-foreground">{product.variantType}:</span>
                                        {variant.label}
                                    </span>
                                </td>
                                <td class="px-4 py-2.5 text-right tabular-nums">{formatPrice(variant.price)}</td>
                                <td class="px-4 py-2.5 text-right font-bold tabular-nums">
                                    {variant.stock.toLocaleString('es-PE')}
                                </td>
                                <td class="px-4 py-2.5 text-right text-muted-foreground tabular-nums">
                                    {equivalent(variant.stock, product.packSize)}
                                </td>
                                <td class="px-4 py-2.5 text-right text-muted-foreground tabular-nums">
                                    {equivalent(variant.stock, product.boxSize)}
                                </td>
                                <td class="px-4 py-2.5"><StockBadge status={getStockStatus(variant.stock)} /></td>
                                <td class="px-4 py-2.5">
                                    <div class="flex justify-end gap-1">
                                        <button
                                            type="button"
                                            onclick={() => (modal = { type: 'entry', variantId: variant.id })}
                                            class="grid size-8 place-items-center rounded-md text-primary hover:bg-primary/10"
                                            aria-label={`Registrar entrada de ${product.name} ${variant.label}`}
                                            title="Registrar entrada"
                                        >
                                            <Icon name="package-plus" class="size-4" />
                                        </button>
                                        {#if first}
                                            <button
                                                type="button"
                                                onclick={() => edit(product.id)}
                                                class="grid size-8 place-items-center rounded-md text-foreground hover:bg-muted"
                                                aria-label={`Editar ${product.name}`}
                                                title="Editar producto"
                                            >
                                                <Icon name="pencil" class="size-4" />
                                            </button>
                                        {/if}
                                    </div>
                                </td>
                            </tr>
                        {/each}
                    {:else}
                        <tr>
                            <td colspan="9" class="px-4 py-12 text-center text-muted-foreground">
                                No hay productos que coincidan.
                            </td>
                        </tr>
                    {/each}
                </tbody>
            </table>
        </div>
    </section>
</main>

{#if modal?.type === 'create'}
    <ProductFormModal onclose={() => (modal = null)} onsaved={saved} />
{:else if modal?.type === 'edit'}
    {#key modal.product.id}
        <ProductFormModal product={modal.product} onclose={() => (modal = null)} onsaved={saved} />
    {/key}
{:else if modal?.type === 'entry'}
    <StockEntryModal {products} defaultVariantId={modal.variantId} onclose={() => (modal = null)} onsaved={saved} />
{/if}
