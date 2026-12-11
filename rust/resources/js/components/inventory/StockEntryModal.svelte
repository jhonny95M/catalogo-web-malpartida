<script lang="ts">
    import { untrack } from 'svelte';
    import Icon from '@/components/Icon.svelte';
    import Modal from '@/components/Modal.svelte';
    import { send } from '@/lib/api';
    import {
        defaultEntryVariantId,
        entryBaseUnits,
        entryQuantity,
        entryUnit,
        entryUnits,
        findEntryVariant,
    } from '@/lib/domain/inventory';
    import { unitFactor, type Product, type SaleUnit } from '@/lib/domain/products';
    import { FIELD, LABEL } from './form-styles';

    /** Registers purchased stock for a variant, converting packs and boxes to base units. */
    let {
        products,
        defaultVariantId,
        onclose,
        onsaved,
    }: { products: Product[]; defaultVariantId?: number; onclose: () => void; onsaved: () => void } = $props();

    let variantId = $state(untrack(() => defaultEntryVariantId(products, defaultVariantId)));
    let unit = $state<SaleUnit>('Unidad');
    let quantity = $state('1');
    let note = $state('');
    let error = $state<string | null>(null);
    let pending = $state(false);

    const hit = $derived(findEntryVariant(products, variantId));
    const units = $derived(entryUnits(hit?.product));
    const activeUnit = $derived(entryUnit(hit?.product, unit));
    const qty = $derived(entryQuantity(quantity));
    const baseUnits = $derived(entryBaseUnits(hit?.product, activeUnit, quantity));

    async function submit(event: SubmitEvent) {
        event.preventDefault();
        if (!variantId) return;
        error = null;
        pending = true;
        const result = await send('POST', '/api/stock-entries', { variantId, unit: activeUnit, quantity: qty, note });
        pending = false;
        if (!result.ok) {
            error = result.error;
            return;
        }
        onsaved();
    }
</script>

<Modal
    title="Entrada de mercadería"
    description="Ingresa compras al almacén. Se convierten automáticamente a unidades base."
    {onclose}
>
    <form onsubmit={submit} class="flex flex-col gap-4 p-5">
        <div>
            <label for="e-variant" class={LABEL}>Producto y variante</label>
            <select id="e-variant" bind:value={variantId} class={FIELD}>
                {#each products as p (p.id)}
                    <optgroup label={`${p.code} · ${p.name}`}>
                        {#each p.variants as v (v.id)}
                            <option value={v.id}>{p.name} — {v.label} (stock: {v.stock})</option>
                        {/each}
                    </optgroup>
                {/each}
            </select>
        </div>

        <fieldset>
            <legend class={LABEL}>Ingresar por</legend>
            <div class="grid grid-cols-3 gap-2">
                {#each units as u (u)}
                    <label
                        class={[
                            'flex h-12 cursor-pointer flex-col items-center justify-center rounded-lg border-2 text-sm leading-tight font-bold transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/30',
                            activeUnit === u ? 'border-primary bg-primary/10 text-primary' : 'border-border text-foreground',
                        ]}
                    >
                        <input
                            type="radio"
                            name="unit"
                            value={u}
                            checked={activeUnit === u}
                            onchange={() => (unit = u)}
                            class="sr-only"
                        />
                        {u}
                        {#if hit && u !== 'Unidad'}
                            <span class="text-[11px] font-medium opacity-75">x{unitFactor(hit.product, u)} u.</span>
                        {/if}
                    </label>
                {/each}
            </div>
        </fieldset>

        <div class="grid gap-3 sm:grid-cols-[140px_1fr]">
            <div>
                <label for="e-qty" class={LABEL}>Cantidad</label>
                <input
                    id="e-qty"
                    type="number"
                    min="1"
                    max="100000"
                    required
                    value={quantity}
                    oninput={(event) => (quantity = event.currentTarget.value)}
                    class={FIELD}
                />
            </div>
            <div>
                <label for="e-note" class={LABEL}>Nota / proveedor (opcional)</label>
                <input
                    id="e-note"
                    maxlength="140"
                    bind:value={note}
                    placeholder="Factura F001-2345, Distribuidora Junín"
                    class={FIELD}
                />
            </div>
        </div>

        {#if hit}
            <div
                data-testid="entry-preview"
                class="flex items-center justify-between rounded-xl bg-secondary px-4 py-3 text-sm"
            >
                <span class="text-muted-foreground"
                    >Stock actual <strong class="text-foreground tabular-nums">{hit.variant.stock}</strong></span
                >
                <span class="font-bold text-success tabular-nums">+{baseUnits} u.</span>
                <Icon name="arrow-right" class="size-4 text-muted-foreground" />
                <span class="text-muted-foreground"
                    >Nuevo <strong class="text-foreground tabular-nums">{hit.variant.stock + baseUnits}</strong></span
                >
            </div>
        {/if}

        {#if error}
            <p role="alert" class="rounded-lg bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
                {error}
            </p>
        {/if}

        <div class="flex justify-end gap-2 border-t border-border pt-4">
            <button
                type="button"
                onclick={onclose}
                class="h-10 rounded-lg border border-border px-4 text-sm font-semibold hover:bg-muted"
            >
                Cancelar
            </button>
            <button
                type="submit"
                disabled={pending || !variantId || !(qty > 0)}
                class="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground hover:brightness-110 disabled:opacity-60"
            >
                {#if pending}
                    <Icon name="loader-circle" class="size-4 animate-spin" />
                {/if}
                Registrar entrada
            </button>
        </div>
    </form>
</Modal>
