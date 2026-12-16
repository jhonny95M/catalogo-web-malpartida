<script lang="ts">
    import Icon from '@/components/Icon.svelte';
    import { send } from '@/lib/api';
    import { formatPrice } from '@/lib/domain/products';
    import { computeClosing, formatDifference, toCents } from '@/lib/domain/route-closing';
    import {
        clampReturned,
        closingPayload,
        differenceReason,
        paymentStatus,
        startedAt,
        type ActiveRoute,
        type Quantities,
        type RouteClosing,
    } from './route-page';

    /** Nightly closing of the active route with flexible real price (discounts/rounding) and payment split. */
    let { route, onclosed }: { route: ActiveRoute; onclosed: (result: RouteClosing) => void } = $props();

    let returned = $state<Quantities>({});
    let collectedInput = $state<string | null>(null);
    let cashInput = $state<string | null>(null);
    let yapeInput = $state('');
    let error = $state<string | null>(null);
    let pending = $state(false);

    const c = $derived(computeClosing(route.items, { returned, collectedInput, cashInput, yapeInput }));
    const differenceCents = $derived(toCents(c.difference));

    type InputEvent = Event & { currentTarget: HTMLInputElement };

    function value(event: InputEvent) {
        error = null;
        return event.currentTarget.value;
    }

    function selectAll(event: FocusEvent & { currentTarget: HTMLInputElement }) {
        event.currentTarget.select();
    }

    function setReturned(id: number, max: number, event: InputEvent) {
        const input = event.currentTarget;
        const next = clampReturned(value(event), max);
        if (input.value !== '' && Number(input.value) !== next) input.value = String(next);
        returned = { ...returned, [id]: next };
    }

    function fillAll(mode: 'sold' | 'returned') {
        error = null;
        returned = mode === 'sold' ? {} : Object.fromEntries(route.items.map((i) => [i.id, i.quantityOut]));
    }

    function splitAll(method: 'cash' | 'yape') {
        error = null;
        const amount = c.collected.toFixed(2);
        cashInput = method === 'cash' ? amount : '0';
        yapeInput = method === 'yape' ? amount : '';
    }

    async function submit() {
        if (!c.paymentsMatch) return;
        error = null;
        pending = true;
        const result = await send<{ ok: true; data: RouteClosing }>(
            'POST',
            '/api/routes/close',
            closingPayload(route, c, returned),
        );
        pending = false;
        if (!result.ok) {
            error = result.error;
            return;
        }
        onclosed(result.data);
    }
</script>

<div class="flex flex-1 flex-col gap-4 px-4 pt-4 pb-48 lg:pb-32">
    <header class="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4">
        <div class="min-w-0">
            <p class="text-xs font-bold tracking-wider text-accent uppercase">Ruta activa</p>
            <p class="truncate text-lg font-bold text-foreground">{route.name}</p>
            <p class="text-sm text-muted-foreground">Salió a las {startedAt(route.createdAt)}</p>
        </div>
        <dl class="flex gap-4 text-right">
            <div>
                <dt class="text-xs text-muted-foreground">Salió</dt>
                <dd class="text-2xl font-extrabold text-foreground tabular-nums">{c.totalOut}</dd>
            </div>
            <div>
                <dt class="text-xs text-muted-foreground">Vendido</dt>
                <dd class="text-2xl font-extrabold text-success tabular-nums">{c.totalSold}</dd>
            </div>
        </dl>
    </header>

    <section aria-labelledby="returns-title" class="overflow-hidden rounded-2xl border border-border bg-card">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
            <h2 id="returns-title" class="text-base font-bold text-foreground">1. Retornados y vendidos</h2>
            <div class="flex gap-1.5">
                <button
                    type="button"
                    onclick={() => fillAll('sold')}
                    class="h-9 rounded-lg bg-muted px-3 text-xs font-semibold text-foreground active:scale-[0.97]"
                >
                    Todo vendido
                </button>
                <button
                    type="button"
                    onclick={() => fillAll('returned')}
                    class="flex h-9 items-center gap-1 rounded-lg bg-muted px-3 text-xs font-semibold text-foreground active:scale-[0.97]"
                >
                    <Icon name="rotate-ccw" class="size-3.5" />
                    Todo regresó
                </button>
            </div>
        </div>

        <table class="w-full table-fixed text-sm">
            <thead class="bg-muted/60 text-xs text-muted-foreground">
                <tr>
                    <th scope="col" class="px-4 py-2 text-left font-semibold">Producto</th>
                    <th scope="col" class="w-14 px-1 py-2 text-center font-semibold">Salió</th>
                    <th scope="col" class="w-20 px-1 py-2 text-center font-semibold">Regresó</th>
                    <th scope="col" class="w-24 px-4 py-2 text-right font-semibold">Vendido</th>
                </tr>
            </thead>
            <tbody class="divide-y divide-border">
                {#each c.rows as r (r.id)}
                    <tr>
                        <td class="px-4 py-2.5">
                            <p class="truncate font-semibold text-foreground">{r.productName}</p>
                            <p class="truncate text-xs text-muted-foreground">
                                {r.variantLabel} · {formatPrice(r.unitPrice)}
                            </p>
                        </td>
                        <td class="px-1 py-2.5 text-center font-bold text-foreground tabular-nums">{r.quantityOut}</td>
                        <td class="px-1 py-2.5 text-center">
                            <label class="sr-only" for={`ret-${r.id}`}>
                                Cantidad que regresó de {r.productName}
                                {r.variantLabel}
                            </label>
                            <input
                                id={`ret-${r.id}`}
                                type="number"
                                inputmode="numeric"
                                min="0"
                                max={r.quantityOut}
                                step="1"
                                value={r.back}
                                onfocus={selectAll}
                                oninput={(event) => setReturned(r.id, r.quantityOut, event)}
                                class="h-11 w-16 rounded-lg border border-input bg-background text-center text-base font-bold text-foreground tabular-nums outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                            />
                        </td>
                        <td class="px-4 py-2.5 text-right">
                            <p
                                class={[
                                    'text-lg font-extrabold tabular-nums',
                                    r.sold > 0 ? 'text-success' : 'text-muted-foreground',
                                ]}
                            >
                                {r.sold}
                            </p>
                            <p class="text-xs text-muted-foreground tabular-nums">{formatPrice(r.subtotal)}</p>
                        </td>
                    </tr>
                {/each}
            </tbody>
        </table>
    </section>

    <section aria-labelledby="prices-title" class="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4">
        <h2 id="prices-title" class="text-base font-bold text-foreground">2. Ajuste de precios</h2>

        <div class="flex items-center justify-between rounded-xl bg-muted px-4 py-3">
            <div>
                <p class="text-sm font-medium text-foreground">Total teórico del sistema</p>
                <p class="text-xs text-muted-foreground">Precio base de catálogo</p>
            </div>
            <p class="text-xl font-bold text-foreground tabular-nums">{formatPrice(c.systemTotal)}</p>
        </div>

        <div>
            <div class="mb-1.5 flex items-center justify-between">
                <label for="collected-total" class="text-sm font-semibold text-foreground">Total real cobrado</label>
                {#if collectedInput !== null}
                    <button
                        type="button"
                        onclick={() => (collectedInput = null)}
                        class="text-xs font-semibold text-primary underline-offset-2 hover:underline"
                    >
                        Usar total del sistema
                    </button>
                {/if}
            </div>
            <div
                class="flex h-16 items-center rounded-2xl border-2 border-primary/40 bg-background px-4 focus-within:border-primary"
            >
                <span class="text-xl font-bold text-muted-foreground">S/</span>
                <input
                    id="collected-total"
                    type="number"
                    inputmode="decimal"
                    min="0"
                    step="0.10"
                    value={collectedInput ?? c.systemTotal.toFixed(2)}
                    onfocus={selectAll}
                    oninput={(event) => (collectedInput = value(event))}
                    class="ml-2 w-full min-w-0 bg-transparent text-3xl font-extrabold text-foreground tabular-nums outline-none"
                />
            </div>
        </div>

        <p
            aria-live="polite"
            class={[
                'flex items-center justify-between gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold',
                differenceCents < 0
                    ? 'bg-destructive/10 text-destructive'
                    : differenceCents > 0
                      ? 'bg-success/15 text-success'
                      : 'bg-muted text-muted-foreground',
            ]}
        >
            <span>Diferencia</span>
            <span class="tabular-nums">{formatDifference(c.difference)} ({differenceReason(c.difference)})</span>
        </p>
    </section>

    <section aria-labelledby="payments-title" class="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 id="payments-title" class="text-base font-bold text-foreground">3. Desglose de pagos</h2>
            <div class="flex gap-1.5">
                <button
                    type="button"
                    onclick={() => splitAll('cash')}
                    class="h-9 rounded-lg bg-muted px-3 text-xs font-semibold text-foreground active:scale-[0.97]"
                >
                    Todo efectivo
                </button>
                <button
                    type="button"
                    onclick={() => splitAll('yape')}
                    class="h-9 rounded-lg bg-muted px-3 text-xs font-semibold text-foreground active:scale-[0.97]"
                >
                    Todo Yape
                </button>
            </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
            <div class="min-w-0">
                <label for="cash-amount" class="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-foreground">
                    <Icon name="banknote" class="size-4" />
                    Monto en Efectivo
                </label>
                <div
                    class="flex h-14 items-center rounded-xl border border-input bg-background px-3 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30"
                >
                    <span class="text-sm font-bold text-muted-foreground">S/</span>
                    <input
                        id="cash-amount"
                        type="number"
                        inputmode="decimal"
                        min="0"
                        step="0.10"
                        value={cashInput ?? c.cash.toFixed(2)}
                        onfocus={selectAll}
                        oninput={(event) => (cashInput = value(event))}
                        class="ml-1.5 w-full min-w-0 bg-transparent text-xl font-bold text-foreground tabular-nums outline-none"
                    />
                </div>
            </div>
            <div class="min-w-0">
                <label for="yape-amount" class="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-foreground">
                    <Icon name="smartphone" class="size-4" />
                    Monto por Yape
                </label>
                <div
                    class="flex h-14 items-center rounded-xl border border-input bg-background px-3 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30"
                >
                    <span class="text-sm font-bold text-muted-foreground">S/</span>
                    <input
                        id="yape-amount"
                        type="number"
                        inputmode="decimal"
                        min="0"
                        step="0.10"
                        placeholder="0.00"
                        value={yapeInput}
                        onfocus={selectAll}
                        oninput={(event) => (yapeInput = value(event))}
                        class="ml-1.5 w-full min-w-0 bg-transparent text-xl font-bold text-foreground tabular-nums outline-none"
                    />
                </div>
            </div>
        </div>

        <div
            aria-live="polite"
            class={[
                'flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold',
                c.paymentsMatch ? 'bg-success/15 text-success' : 'bg-destructive/10 text-destructive',
            ]}
        >
            <Icon name={c.paymentsMatch ? 'circle-check' : 'triangle-alert'} class="size-5 shrink-0" />
            <span>{paymentStatus(c)}</span>
        </div>
    </section>

    <div
        class="fixed inset-x-0 bottom-16 z-30 border-t border-border bg-background/95 px-4 pt-3 pb-3 backdrop-blur lg:bottom-0 lg:pl-28"
    >
        <div class="mx-auto flex max-w-2xl flex-col gap-2">
            {#if error}
                <p role="alert" class="rounded-xl bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
                    {error}
                </p>
            {/if}
            <button
                type="button"
                onclick={submit}
                disabled={!c.paymentsMatch || pending}
                class="flex min-h-16 w-full items-center justify-center gap-3 rounded-2xl bg-accent px-5 py-3 text-left text-base leading-tight font-bold text-accent-foreground shadow-lg active:scale-[0.99] disabled:opacity-50 sm:text-lg"
            >
                {#if pending}
                    <Icon name="loader-circle" class="size-6 shrink-0 animate-spin" />
                {:else}
                    <Icon name="circle-check" class="size-6 shrink-0" />
                {/if}
                <span>
                    Guardar Cierre, Actualizar Stock y Registrar Dinero
                    <span class="block text-sm font-semibold tabular-nums opacity-90">{formatPrice(c.collected)}</span>
                </span>
            </button>
        </div>
    </div>
</div>
