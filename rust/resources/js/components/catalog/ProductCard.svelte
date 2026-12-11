<script lang="ts">
    import Icon from '../Icon.svelte';
    import StockBadge from '../StockBadge.svelte';
    import { formatPrice, getListPrice, getStockStatus, type Product } from '@/lib/domain/products';

    let {
        product,
        quantityOf,
        maxOf,
        onchange,
    }: {
        product: Product;
        /** Quantity of a variant already in the order (in units). */
        quantityOf: (variantId: number) => number;
        /** Largest unit quantity allowed for a variant given stock and the rest of the order. */
        maxOf: (variantId: number) => number;
        onchange: (change: { variantId: number; delta: number }) => void;
    } = $props();

    const stars = [1, 2, 3, 4, 5];

    const firstAvailable = $derived(product.variants.find((v) => v.stock > 0) ?? product.variants[0]);
    // Writable derived: follows the product's first available variant until the shopper picks another.
    let selectedId = $derived(firstAvailable.id);
    const selected = $derived(product.variants.find((v) => v.id === selectedId) ?? firstAvailable);
    const status = $derived(getStockStatus(selected.stock));
    const isOut = $derived(status === 'out');
    const quantity = $derived(quantityOf(selected.id));
    const max = $derived(maxOf(selected.id));
    const listPrice = $derived(getListPrice(selected.price, product.discount));
    const selectId = $derived(`variant-${product.id}`);
    const rounded = $derived(Math.round(product.rating));

    function change(delta: number) {
        onchange({ variantId: selected.id, delta });
    }
</script>

<article class="flex flex-col overflow-hidden rounded-xl bg-card transition hover:shadow-md">
    <div class="relative aspect-square border-b border-border bg-card">
        <img
            src={product.image || '/placeholder.svg'}
            alt={product.name}
            loading="lazy"
            sizes="(min-width: 1280px) 22vw, (min-width: 640px) 33vw, 50vw"
            class={['absolute inset-0 size-full object-cover', isOut && 'opacity-50 grayscale']}
        />
        <StockBadge {status} class="absolute top-2 left-2" />
    </div>

    <div class="flex flex-1 flex-col gap-2 p-3 sm:p-4">
        <div>
            <p class="text-[11px] tracking-wide text-muted-foreground uppercase">{product.brand}</p>
            <h3 class="line-clamp-2 text-sm leading-snug font-bold text-pretty text-card-foreground sm:text-[15px]">
                {product.name}
            </h3>
        </div>

        <div>
            <label for={selectId} class="mb-1 block text-[11px] text-muted-foreground">{product.variantType}</label>
            <div class="relative flex items-center">
                {#if selected.swatch}
                    <span
                        aria-hidden="true"
                        class="pointer-events-none absolute left-2.5 size-3.5 rounded-full border border-black/15"
                        style:background-color={selected.swatch}
                    ></span>
                {/if}
                <select
                    id={selectId}
                    value={selected.id}
                    onchange={(event) => (selectedId = Number(event.currentTarget.value))}
                    class={[
                        'h-9 w-full cursor-pointer appearance-none truncate rounded-md border border-border bg-card pr-8 text-sm text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20',
                        selected.swatch ? 'pl-8' : 'pl-2.5',
                    ]}
                >
                    {#each product.variants as variant (variant.id)}
                        <option value={variant.id}>{variant.label}{variant.stock <= 0 ? ' (agotado)' : ''}</option>
                    {/each}
                </select>
                <Icon name="chevron-down" class="pointer-events-none absolute right-2 size-4 text-muted-foreground" />
            </div>
        </div>

        <div class="mt-1">
            <div class="flex flex-wrap items-center gap-1.5">
                <p class={['text-lg font-bold', listPrice ? 'text-sale' : 'text-foreground']}>
                    {formatPrice(selected.price)}
                </p>
                {#if product.discount}
                    <span class="rounded-sm bg-sale px-1 py-px text-[11px] font-bold text-white">-{product.discount}%</span>
                {/if}
            </div>
            {#if listPrice}
                <p class="text-xs text-muted-foreground line-through">{formatPrice(listPrice)}</p>
            {/if}
        </div>

        {#if product.delivery}
            <p
                class="inline-flex w-fit items-center gap-1 rounded-sm bg-primary/10 px-1.5 py-0.5 text-xs font-medium text-primary"
            >
                <Icon name={product.delivery === 'Delivery hoy' ? 'truck' : 'store'} class="size-3.5" />
                {product.delivery}
            </p>
        {/if}

        <div class="flex items-center gap-1">
            <div class="flex" role="img" aria-label={`Calificación ${product.rating} de 5`}>
                {#each stars as n (n)}
                    <Icon
                        name="star"
                        class={n <= rounded ? 'size-3.5 fill-warning text-warning' : 'size-3.5 fill-muted text-muted'}
                    />
                {/each}
            </div>
            <span class="text-[11px] text-muted-foreground">({product.reviews})</span>
        </div>

        <div class="mt-auto pt-2">
            {#if quantity > 0}
                <div class="flex h-10 items-center justify-between rounded-full bg-primary text-primary-foreground">
                    <button
                        type="button"
                        onclick={() => change(-1)}
                        class="grid size-10 place-items-center rounded-full"
                        aria-label={`Quitar una unidad de ${product.name}`}
                    >
                        <Icon name="minus" class="size-4" />
                    </button>
                    <span class="text-sm font-bold" aria-live="polite">{quantity} en pedido</span>
                    <button
                        type="button"
                        onclick={() => change(1)}
                        disabled={quantity >= max}
                        class="grid size-10 place-items-center rounded-full disabled:opacity-40"
                        aria-label={`Agregar una unidad de ${product.name}`}
                    >
                        <Icon name="plus" class="size-4" />
                    </button>
                </div>
            {:else}
                <button
                    type="button"
                    onclick={() => change(1)}
                    disabled={isOut || max < 1}
                    class="h-10 w-full rounded-full bg-foreground text-sm font-bold text-background transition hover:bg-primary disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
                >
                    {isOut ? 'Sin stock' : 'Agregar al pedido'}
                </button>
            {/if}
        </div>
    </div>
</article>
