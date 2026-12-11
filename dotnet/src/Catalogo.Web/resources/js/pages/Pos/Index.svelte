<script module lang="ts">
    export { default as layout } from '@/layouts/AppLayout.svelte';
</script>

<script lang="ts">
    import { router } from '@inertiajs/svelte';
    import Icon from '@/components/Icon.svelte';
    import QuantityStepper from '@/components/QuantityStepper.svelte';
    import StockBadge from '@/components/StockBadge.svelte';
    import SaleTicketDialog from '@/components/pos/SaleTicketDialog.svelte';
    import { send } from '@/lib/api';
    import {
        cartTotals,
        maxQuantity,
        resolveLines,
        setLineQuantity,
        switchLineUnit,
        type CartLine,
        type ResolvedLine,
    } from '@/lib/domain/cart';
    import {
        CATEGORIES,
        availableUnits,
        formatPrice,
        getStockStatus,
        unitLabel,
        type Category,
        type Product,
        type SaleUnit,
    } from '@/lib/domain/products';
    import {
        PAYMENT_METHODS,
        addUnit,
        baseUnitsByVariant,
        brandOptions,
        canRegisterSale,
        colorOptions,
        isValidDoc,
        sanitizeDoc,
        saleInput,
        searchVariants,
        type PaymentMethod,
        type SaleTicket,
    } from '@/lib/domain/sale';
    import type { IconName } from '@/lib/icons';

    let { products }: { products: Product[] } = $props();

    const categories: (Category | 'Todos')[] = ['Todos', ...CATEGORIES];
    const paymentIcons: Record<PaymentMethod, IconName> = { Efectivo: 'banknote', 'Yape/Plin': 'smartphone' };
    const today = new Date().toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' });

    let query = $state('');
    let category = $state<Category | 'Todos'>('Todos');
    let brand = $state('Todas');
    let color = $state('Todos');
    let lines = $state<CartLine[]>([]);
    let payment = $state<PaymentMethod>('Efectivo');
    let customerName = $state('');
    let customerDoc = $state('');
    let error = $state<string | null>(null);
    let ticket = $state<SaleTicket | null>(null);
    let pending = $state(false);

    const brands = $derived(brandOptions(products));
    const colors = $derived(colorOptions(products));
    const results = $derived(searchVariants(products, { query, category, brand, color }));
    const resolved = $derived(resolveLines(lines, products));
    const total = $derived(cartTotals(resolved).total);
    const inSale = $derived(baseUnitsByVariant(resolved));
    const docValid = $derived(isValidDoc(customerDoc));
    const canSubmit = $derived(canRegisterSale({ pending, lineCount: resolved.length, customerDoc }));

    function maxFor(line: ResolvedLine) {
        return maxQuantity(lines, products, line.variantId, line.unit);
    }

    function setQuantity(line: ResolvedLine, quantity: number) {
        lines = setLineQuantity(lines, line.variantId, line.unit, quantity);
    }

    function changeUnit(line: ResolvedLine, event: Event & { currentTarget: HTMLSelectElement }) {
        const to = event.currentTarget.value as SaleUnit;
        lines = switchLineUnit(lines, products, line.variantId, line.unit, to);
    }

    function setDoc(event: Event & { currentTarget: HTMLInputElement }) {
        const digits = sanitizeDoc(event.currentTarget.value);
        event.currentTarget.value = digits;
        customerDoc = digits;
    }

    async function submit() {
        error = null;
        pending = true;
        const result = await send<{ ok: true; ticket: SaleTicket }>(
            'POST',
            '/api/sales',
            saleInput(lines, payment, customerName, customerDoc),
        );
        pending = false;
        if (!result.ok) {
            error = result.error;
            return;
        }
        ticket = result.ticket;
        lines = [];
        customerName = '';
        customerDoc = '';
        router.reload({ only: ['products'] });
    }
</script>

<div class="flex min-h-dvh flex-col lg:h-dvh lg:min-h-0">
    <header class="border-b border-border bg-card print:hidden">
        <div class="flex flex-wrap items-center justify-between gap-2 px-4 py-3 lg:px-6">
            <div>
                <p class="text-xs font-bold tracking-widest text-accent uppercase">Vista administrador</p>
                <h1 class="text-xl font-extrabold tracking-tight text-foreground lg:text-2xl">POS · Ventas mostrador</h1>
            </div>
            <p class="text-sm text-muted-foreground">{today}</p>
        </div>
    </header>

    <div class="grid min-h-0 flex-1 lg:grid-cols-[1fr_420px] print:hidden">
        <section aria-label="Buscar productos" class="flex min-h-0 flex-col gap-3 p-4 lg:p-5">
            <div class="relative">
                <Icon
                    name="search"
                    class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <label for="pos-search" class="sr-only">Buscar por código, nombre o marca</label>
                <!-- svelte-ignore a11y_autofocus -->
                <input
                    id="pos-search"
                    type="search"
                    autofocus
                    bind:value={query}
                    placeholder="Buscar por código, nombre o marca…"
                    class="h-11 w-full rounded-xl border border-border bg-card pr-9 pl-9 text-sm text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 [&::-webkit-search-cancel-button]:hidden"
                />
                {#if query}
                    <button
                        type="button"
                        onclick={() => (query = '')}
                        class="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-muted"
                        aria-label="Limpiar búsqueda"
                    >
                        <Icon name="x" class="size-4" />
                    </button>
                {/if}
            </div>

            <div class="flex flex-wrap items-center gap-2">
                <div class="flex flex-wrap gap-1" role="group" aria-label="Categoría">
                    {#each categories as c (c)}
                        <button
                            type="button"
                            onclick={() => (category = c)}
                            aria-pressed={category === c}
                            class={[
                                'rounded-full border px-3 py-1 text-xs font-medium transition',
                                category === c
                                    ? 'border-primary bg-primary text-primary-foreground'
                                    : 'border-border bg-card text-foreground hover:border-primary/40',
                            ]}
                        >
                            {c}
                        </button>
                    {/each}
                </div>
                <div class="ml-auto flex gap-2">
                    <label class="sr-only" for="pos-brand">Marca</label>
                    <select
                        id="pos-brand"
                        bind:value={brand}
                        class="h-9 rounded-lg border border-border bg-card px-2.5 text-sm text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
                    >
                        <option value="Todas">Marca: todas</option>
                        {#each brands as b (b)}
                            <option value={b}>{b}</option>
                        {/each}
                    </select>
                    <label class="sr-only" for="pos-color">Color</label>
                    <select
                        id="pos-color"
                        bind:value={color}
                        class="h-9 rounded-lg border border-border bg-card px-2.5 text-sm text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
                    >
                        <option value="Todos">Color: todos</option>
                        {#each colors as c (c)}
                            <option value={c}>{c}</option>
                        {/each}
                    </select>
                </div>
            </div>

            <div class="min-h-0 flex-1 overflow-y-auto">
                {#if results.length === 0}
                    <div class="flex flex-col items-center gap-2 rounded-xl bg-card py-16 text-center">
                        <Icon name="package-search" class="size-10 text-muted-foreground" />
                        <p class="font-semibold text-foreground">Sin resultados</p>
                    </div>
                {:else}
                    <ul class="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                        {#each results as result (result.variant.id)}
                            {@const inCart = inSale.get(result.variant.id) ?? 0}
                            {@const remaining = result.variant.stock - inCart}
                            <li>
                                <button
                                    data-testid="pos-tile"
                                    type="button"
                                    onclick={() => (lines = addUnit(lines, products, result.variant.id))}
                                    disabled={remaining <= 0}
                                    class="group flex h-full w-full flex-col overflow-hidden rounded-xl border border-border bg-card text-left transition hover:border-primary hover:shadow-sm disabled:cursor-not-allowed disabled:opacity-55"
                                >
                                    <div class="relative aspect-[4/3] w-full">
                                        <img
                                            src={result.product.image || '/placeholder.svg'}
                                            alt=""
                                            loading="lazy"
                                            class="absolute inset-0 size-full object-cover"
                                        />
                                        <StockBadge
                                            status={getStockStatus(result.variant.stock)}
                                            class="absolute top-1.5 left-1.5"
                                        />
                                        {#if inCart > 0}
                                            <span
                                                class="absolute top-1.5 right-1.5 grid min-w-6 place-items-center rounded-full bg-accent px-1.5 text-xs font-bold text-accent-foreground"
                                            >
                                                {inCart}
                                            </span>
                                        {/if}
                                    </div>
                                    <div class="flex flex-1 flex-col gap-0.5 p-2.5">
                                        <p class="font-mono text-[10px] text-muted-foreground">{result.product.code}</p>
                                        <p class="line-clamp-2 text-[13px] leading-snug font-bold text-foreground">
                                            {result.product.name}
                                        </p>
                                        <p class="flex items-center gap-1 text-xs text-muted-foreground">
                                            {#if result.variant.swatch}
                                                <span
                                                    class="size-2.5 rounded-full border border-black/15"
                                                    style:background-color={result.variant.swatch}
                                                    aria-hidden="true"
                                                ></span>
                                            {/if}
                                            {result.variant.label} · {remaining > 0 ? remaining : 0} u.
                                        </p>
                                        <p class="mt-auto pt-1 text-sm font-extrabold text-foreground tabular-nums">
                                            {formatPrice(result.variant.price)}
                                        </p>
                                    </div>
                                </button>
                            </li>
                        {/each}
                    </ul>
                {/if}
            </div>
        </section>

        <section
            aria-labelledby="active-sale"
            class="flex min-h-0 flex-col border-t border-border bg-card lg:border-t-0 lg:border-l"
        >
            <div class="flex items-center justify-between border-b border-border px-4 py-3">
                <h2 id="active-sale" class="font-bold text-foreground">Venta activa</h2>
                {#if resolved.length > 0}
                    <button
                        type="button"
                        onclick={() => (lines = [])}
                        class="text-xs font-medium text-muted-foreground hover:text-destructive"
                    >
                        Limpiar
                    </button>
                {/if}
            </div>

            <ul class="min-h-40 flex-1 divide-y divide-border overflow-y-auto">
                {#each resolved as line (line.key)}
                    <li class="flex flex-col gap-2 px-4 py-3">
                        <div class="flex items-start justify-between gap-2">
                            <div class="min-w-0">
                                <p class="truncate text-sm font-bold text-foreground">{line.product.name}</p>
                                <p class="text-xs text-muted-foreground">
                                    {line.variant.label} · {formatPrice(line.unitPrice)} c/u
                                </p>
                            </div>
                            <button
                                type="button"
                                onclick={() => setQuantity(line, 0)}
                                class="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive"
                                aria-label={`Quitar ${line.product.name}`}
                            >
                                <Icon name="trash-2" class="size-3.5" />
                            </button>
                        </div>
                        <div class="flex items-center justify-between gap-2">
                            <label class="sr-only" for={`unit-${line.key}`}>Presentación</label>
                            <select
                                id={`unit-${line.key}`}
                                value={line.unit}
                                onchange={(event) => changeUnit(line, event)}
                                class="h-8 rounded-lg border border-border bg-card px-2.5 text-xs text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
                            >
                                {#each availableUnits(line.product) as unit (unit)}
                                    <option value={unit}>{unitLabel(line.product, unit)}</option>
                                {/each}
                            </select>
                            <QuantityStepper
                                size="sm"
                                value={line.quantity}
                                max={maxFor(line)}
                                label={line.product.name}
                                onchange={(quantity) => setQuantity(line, quantity)}
                            />
                            <p class="w-20 text-right text-sm font-bold text-foreground tabular-nums">
                                {formatPrice(line.subtotal)}
                            </p>
                        </div>
                    </li>
                {:else}
                    <li class="px-4 py-10 text-center text-sm text-muted-foreground">
                        Toca un producto para agregarlo a la venta.
                    </li>
                {/each}
            </ul>

            <div class="flex flex-col gap-3 border-t border-border bg-secondary p-4">
                <fieldset>
                    <legend class="mb-1.5 text-xs font-semibold text-muted-foreground">Medio de pago</legend>
                    <div class="grid grid-cols-2 gap-2">
                        {#each PAYMENT_METHODS as option (option)}
                            <label
                                class={[
                                    'flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border-2 text-sm font-bold transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/30',
                                    payment === option
                                        ? 'border-primary bg-primary/10 text-primary'
                                        : 'border-border bg-card text-foreground',
                                ]}
                            >
                                <input type="radio" name="payment" value={option} bind:group={payment} class="sr-only" />
                                <Icon name={paymentIcons[option]} class="size-4" />
                                {option}
                            </label>
                        {/each}
                    </div>
                </fieldset>

                <fieldset class="grid grid-cols-[1fr_130px] gap-2">
                    <legend class="mb-1.5 text-xs font-semibold text-muted-foreground">Boleta simple (opcional)</legend>
                    <label class="sr-only" for="cust-name">Nombre del cliente</label>
                    <input
                        id="cust-name"
                        bind:value={customerName}
                        maxlength="80"
                        placeholder="Nombre del cliente"
                        class="h-10 rounded-lg border border-border bg-card px-3 text-sm outline-none focus-visible:border-primary"
                    />
                    <label class="sr-only" for="cust-doc">DNI o RUC</label>
                    <input
                        id="cust-doc"
                        value={customerDoc}
                        oninput={setDoc}
                        inputmode="numeric"
                        placeholder="DNI / RUC"
                        aria-invalid={!docValid}
                        class={[
                            'h-10 rounded-lg border bg-card px-3 text-sm tabular-nums outline-none focus-visible:border-primary',
                            docValid ? 'border-border' : 'border-destructive',
                        ]}
                    />
                </fieldset>

                <div class="flex items-baseline justify-between">
                    <span class="text-sm font-semibold text-muted-foreground">Total a cobrar</span>
                    <span data-testid="pos-total" class="text-3xl font-extrabold text-foreground tabular-nums">
                        {formatPrice(total)}
                    </span>
                </div>

                {#if error}
                    <p role="alert" class="rounded-lg bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
                        {error}
                    </p>
                {/if}

                <button
                    type="button"
                    onclick={submit}
                    disabled={!canSubmit}
                    class="flex h-14 items-center justify-center gap-2 rounded-xl bg-primary text-base font-extrabold text-primary-foreground transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    {#if pending}
                        <Icon name="loader-circle" class="size-5 animate-spin" />
                    {:else}
                        <Icon name="printer" class="size-5" />
                    {/if}
                    Registrar Venta / Imprimir Ticket
                </button>
            </div>
        </section>
    </div>

    {#if ticket}
        <SaleTicketDialog {ticket} onclose={() => (ticket = null)} />
    {/if}
</div>
