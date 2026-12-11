<script lang="ts">
    import { untrack } from 'svelte';
    import Icon from '@/components/Icon.svelte';
    import Modal from '@/components/Modal.svelte';
    import { send } from '@/lib/api';
    import { newVariantDraft, productForm, productInput } from '@/lib/domain/inventory';
    import { CATEGORIES, PRODUCT_IMAGES, VARIANT_TYPES, type Product } from '@/lib/domain/products';
    import { FIELD, LABEL } from './form-styles';

    /** Creates a product, or edits `product` when given. Stock of existing variants is read-only here. */
    let { product, onclose, onsaved }: { product?: Product; onclose: () => void; onsaved: () => void } = $props();

    let form = $state(untrack(() => productForm(product)));
    let error = $state<string | null>(null);
    let pending = $state(false);

    const editing = $derived(Boolean(product));

    function setCode(event: Event & { currentTarget: HTMLInputElement }) {
        event.currentTarget.value = event.currentTarget.value.toUpperCase();
        form.code = event.currentTarget.value;
    }

    function removeVariant(key: string) {
        form.variants = form.variants.filter((v) => v.key !== key);
    }

    function addVariant() {
        form.variants = [...form.variants, newVariantDraft(form.variants, form.variantType)];
    }

    async function submit(event: SubmitEvent) {
        event.preventDefault();
        error = null;
        const input = productInput(form);
        pending = true;
        const result = product
            ? await send('PUT', `/api/products/${product.id}`, input)
            : await send('POST', '/api/products', input);
        pending = false;
        if (!result.ok) {
            error = result.error;
            return;
        }
        onsaved();
    }
</script>

<Modal
    title={editing ? 'Editar producto' : 'Registrar nuevo producto'}
    description="Define variantes y equivalencias: 1 paquete y 1 caja en unidades base."
    class="w-[min(96vw,760px)]"
    {onclose}
>
    <form onsubmit={submit} class="flex flex-col gap-5 p-5">
        <div class="grid gap-3 sm:grid-cols-[140px_1fr]">
            <div>
                <label for="p-code" class={LABEL}>Código</label>
                <input
                    id="p-code"
                    required
                    value={form.code}
                    oninput={setCode}
                    placeholder="MER-010"
                    class={`${FIELD} font-mono`}
                />
            </div>
            <div>
                <label for="p-name" class={LABEL}>Nombre</label>
                <input id="p-name" required bind:value={form.name} placeholder="Hilo de algodón 100 m" class={FIELD} />
            </div>
        </div>

        <div class="grid gap-3 sm:grid-cols-4">
            <div class="sm:col-span-2">
                <label for="p-brand" class={LABEL}>Marca</label>
                <input id="p-brand" required bind:value={form.brand} class={FIELD} />
            </div>
            <div>
                <label for="p-cat" class={LABEL}>Categoría</label>
                <select id="p-cat" bind:value={form.category} class={FIELD}>
                    {#each CATEGORIES as c (c)}
                        <option value={c}>{c}</option>
                    {/each}
                </select>
            </div>
            <div>
                <label for="p-disc" class={LABEL}>Descuento %</label>
                <input
                    id="p-disc"
                    type="number"
                    min="1"
                    max="90"
                    value={form.discount}
                    oninput={(event) => (form.discount = event.currentTarget.value)}
                    placeholder="—"
                    class={FIELD}
                />
            </div>
        </div>

        <fieldset class="rounded-xl border border-border p-4">
            <legend class="px-1 text-sm font-bold">Unidades de medida</legend>
            <div class="grid gap-3 sm:grid-cols-3">
                <div>
                    <span class={LABEL}>Unidad base</span>
                    <p class="flex h-10 items-center rounded-lg bg-secondary px-3 text-sm font-semibold">1 unidad</p>
                </div>
                <div>
                    <label for="p-pack" class={LABEL}>1 paquete = unidades</label>
                    <input
                        id="p-pack"
                        type="number"
                        min="1"
                        required
                        value={form.packSize}
                        oninput={(event) => (form.packSize = event.currentTarget.value)}
                        class={FIELD}
                    />
                </div>
                <div>
                    <label for="p-box" class={LABEL}>1 caja = unidades</label>
                    <input
                        id="p-box"
                        type="number"
                        min="1"
                        required
                        value={form.boxSize}
                        oninput={(event) => (form.boxSize = event.currentTarget.value)}
                        class={FIELD}
                    />
                </div>
            </div>
            <p class="mt-2 text-xs text-muted-foreground">Usa 1 si el producto no se vende por paquete o caja.</p>
        </fieldset>

        <fieldset class="rounded-xl border border-border p-4">
            <legend class="px-1 text-sm font-bold">Variantes</legend>
            <div class="mb-3 flex items-center gap-2">
                <label for="p-vtype" class="text-xs font-semibold text-muted-foreground">Atributo</label>
                <select id="p-vtype" bind:value={form.variantType} class={`${FIELD} h-9 w-auto`}>
                    {#each VARIANT_TYPES as t (t)}
                        <option value={t}>{t}</option>
                    {/each}
                </select>
            </div>
            <ul class="flex flex-col gap-2">
                {#each form.variants as v, index (v.key)}
                    {@const first = index === 0}
                    <li class="grid grid-cols-[auto_1fr_100px_100px_auto] items-end gap-2">
                        <div>
                            {#if first}
                                <span class={LABEL}>Color</span>
                            {/if}
                            <div class="flex h-10 items-center gap-1.5">
                                <input
                                    type="checkbox"
                                    bind:checked={v.useSwatch}
                                    aria-label="Usar muestra de color"
                                    class="size-4 accent-primary"
                                />
                                <input
                                    type="color"
                                    bind:value={v.swatch}
                                    disabled={!v.useSwatch}
                                    aria-label="Muestra de color"
                                    class="size-8 cursor-pointer rounded border border-border bg-card disabled:opacity-30"
                                />
                            </div>
                        </div>
                        <div>
                            {#if first}
                                <span class={LABEL}>Nombre ({form.variantType.toLowerCase()})</span>
                            {/if}
                            <input
                                required
                                bind:value={v.label}
                                aria-label="Nombre de variante"
                                placeholder="Verde selva"
                                class={FIELD}
                            />
                        </div>
                        <div>
                            {#if first}
                                <span class={LABEL}>Precio u. S/</span>
                            {/if}
                            <input
                                required
                                type="number"
                                min="0.01"
                                step="0.01"
                                value={v.price}
                                oninput={(event) => (v.price = event.currentTarget.value)}
                                aria-label="Precio por unidad"
                                class={FIELD}
                            />
                        </div>
                        <div>
                            {#if first}
                                <span class={LABEL}>Stock inicial</span>
                            {/if}
                            <input
                                type="number"
                                min="0"
                                value={v.initialStock}
                                disabled={!!v.id}
                                title={v.id ? 'Usa "Entrada de mercadería" para modificar stock' : ''}
                                oninput={(event) => (v.initialStock = event.currentTarget.value)}
                                aria-label="Stock inicial en unidades"
                                class={`${FIELD} disabled:bg-secondary disabled:text-muted-foreground`}
                            />
                        </div>
                        <button
                            type="button"
                            onclick={() => removeVariant(v.key)}
                            disabled={form.variants.length === 1 || !!v.id}
                            class="grid size-10 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive disabled:opacity-30"
                            aria-label="Quitar variante"
                        >
                            <Icon name="trash-2" class="size-4" />
                        </button>
                    </li>
                {/each}
            </ul>
            <button
                type="button"
                onclick={addVariant}
                class="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
            >
                <Icon name="plus" class="size-4" />
                Agregar variante
            </button>
        </fieldset>

        <fieldset>
            <legend class={LABEL}>Imagen</legend>
            <div class="flex flex-wrap gap-2">
                {#each PRODUCT_IMAGES as src (src)}
                    <label
                        class={[
                            'relative size-14 cursor-pointer overflow-hidden rounded-lg border-2 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/40',
                            form.image === src ? 'border-primary' : 'border-transparent opacity-70 hover:opacity-100',
                        ]}
                    >
                        <input type="radio" name="image" value={src} bind:group={form.image} class="sr-only" />
                        <span class="sr-only">{src.split('/').pop()}</span>
                        <img {src} alt="" width="56" height="56" loading="lazy" class="size-full object-cover" />
                    </label>
                {/each}
            </div>
        </fieldset>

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
                disabled={pending}
                class="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground hover:brightness-110 disabled:opacity-60"
            >
                {#if pending}
                    <Icon name="loader-circle" class="size-4 animate-spin" />
                {/if}
                {editing ? 'Guardar cambios' : 'Registrar producto'}
            </button>
        </div>
    </form>
</Modal>
