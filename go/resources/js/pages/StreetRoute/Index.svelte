<script module lang="ts">
    export { default as layout } from '@/layouts/AppLayout.svelte';
</script>

<script lang="ts">
    import { router } from '@inertiajs/svelte';
    import Icon from '@/components/Icon.svelte';
    import ThemeToggle from '@/components/ThemeToggle.svelte';
    import ClosingTab from '@/components/route/ClosingTab.svelte';
    import DispatchTab from '@/components/route/DispatchTab.svelte';
    import { defaultTab, type ActiveRoute, type Tab } from '@/components/route/route-page';
    import type { Product } from '@/lib/domain/products';

    let { products, activeRoute }: { products: Product[]; activeRoute: ActiveRoute | null } = $props();

    const TABS: { value: Tab; label: string; hint: string }[] = [
        { value: 'salida', label: 'Salida', hint: 'Mañana' },
        { value: 'cierre', label: 'Cierre', hint: 'Noche' },
    ];

    let chosenTab = $state<Tab | null>(null);
    const tab = $derived(defaultTab(chosenTab, activeRoute));

    /** Stock and the active route changed on the server. */
    function refresh(nextTab: Tab) {
        chosenTab = nextTab;
        router.reload({ only: ['products', 'activeRoute'] });
    }
</script>

<main class="mx-auto flex min-h-dvh w-full max-w-2xl flex-col">
    <header class="sticky top-0 z-30 border-b border-border bg-background/95 px-4 pt-4 pb-3 backdrop-blur">
        <div class="flex items-start justify-between gap-3">
            <div>
                <p class="text-xs font-bold tracking-widest text-accent uppercase">Ventas de calle</p>
                <h1 class="text-2xl leading-tight font-extrabold tracking-tight text-balance text-foreground">
                    Control de Ventas de Calle y Ruta
                </h1>
            </div>
            <ThemeToggle />
        </div>

        <div role="tablist" aria-label="Pasos de la ruta" class="mt-4 grid grid-cols-2 gap-1 rounded-2xl bg-muted p-1">
            {#each TABS as t, index (t.value)}
                <button
                    type="button"
                    role="tab"
                    id={`tab-${t.value}`}
                    aria-selected={tab === t.value}
                    aria-controls={`panel-${t.value}`}
                    onclick={() => (chosenTab = t.value)}
                    class={[
                        'flex h-14 items-center justify-center gap-2 rounded-xl text-base font-bold transition',
                        tab === t.value ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground',
                    ]}
                >
                    {#if t.value === 'salida'}
                        <Icon name="sunrise" class="size-5" />
                    {:else}
                        <Icon name="moon-star" class="size-5" />
                    {/if}
                    <span>
                        {index + 1}. {t.label}
                        <span class="ml-1 font-medium text-muted-foreground">· {t.hint}</span>
                    </span>
                    {#if t.value === 'cierre' && activeRoute}
                        <span class="size-2 rounded-full bg-accent" aria-label="Ruta activa"></span>
                    {/if}
                </button>
            {/each}
        </div>
    </header>

    <div id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`} class="flex flex-1 flex-col">
        {#if tab === 'salida'}
            <DispatchTab
                {products}
                {activeRoute}
                ondispatched={() => refresh('cierre')}
                ongotoclosing={() => (chosenTab = 'cierre')}
            />
        {:else}
            <ClosingTab
                {activeRoute}
                onclosed={() => refresh('cierre')}
                ongotodispatch={() => (chosenTab = 'salida')}
            />
        {/if}
    </div>
</main>
