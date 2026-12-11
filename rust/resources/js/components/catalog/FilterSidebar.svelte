<script lang="ts">
    import { CATEGORIES, type Category } from '@/lib/domain/products';

    let {
        category = $bindable(),
        onlyInStock = $bindable(),
        onlyDeals = $bindable(),
        total,
    }: { category: Category | 'Todos'; onlyInStock: boolean; onlyDeals: boolean; total: number } = $props();

    const options: (Category | 'Todos')[] = ['Todos', ...CATEGORIES];
</script>

<div class="hidden w-64 shrink-0 self-start rounded-xl bg-card p-5 lg:sticky lg:top-36 lg:block">
    <aside>
        <h2 class="text-lg font-bold text-foreground">{category === 'Todos' ? 'Catálogo' : category}</h2>
        <p class="mt-1 text-xs text-muted-foreground">Resultados ({total})</p>

        <div class="mt-5 border-t border-border pt-4">
            <h3 class="mb-2.5 text-sm font-bold text-foreground">Categoría</h3>
            <div class="flex flex-wrap gap-2">
                {#each options as option (option)}
                    <button
                        type="button"
                        onclick={() => (category = option)}
                        aria-pressed={category === option}
                        class={[
                            'rounded-md border px-2.5 py-1 text-sm transition',
                            category === option
                                ? 'border-primary bg-primary/10 font-semibold text-primary'
                                : 'border-border bg-secondary text-foreground hover:border-primary/40',
                        ]}
                    >
                        {option}
                    </button>
                {/each}
            </div>
        </div>

        <div class="mt-5 border-t border-border pt-4">
            <h3 class="mb-2.5 text-sm font-bold text-foreground">Disponibilidad</h3>
            <label class="flex cursor-pointer items-center gap-2 text-sm text-foreground">
                <input type="checkbox" bind:checked={onlyInStock} class="size-4 accent-primary" />
                Solo productos con stock
            </label>
        </div>

        <div class="mt-5 border-t border-border pt-4">
            <h3 class="mb-2.5 text-sm font-bold text-foreground">Promociones</h3>
            <label class="flex cursor-pointer items-center gap-2 text-sm text-foreground">
                <input type="checkbox" bind:checked={onlyDeals} class="size-4 accent-primary" />
                Solo con descuento
            </label>
        </div>
    </aside>
</div>
