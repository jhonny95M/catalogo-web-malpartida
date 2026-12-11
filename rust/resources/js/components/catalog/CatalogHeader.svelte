<script lang="ts">
    import { Link } from '@inertiajs/svelte';
    import BrandLogo from '../BrandLogo.svelte';
    import Icon from '../Icon.svelte';

    let { query = $bindable(), cartCount }: { query: string; cartCount: number } = $props();
</script>

<div class="sticky top-0 z-20 block bg-card shadow-sm">
    <header>
        <div class="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 lg:flex-nowrap lg:py-4">
            <Link href="/" aria-label="Inversiones Malpartida, inicio">
                <BrandLogo showTagline />
            </Link>

            <div class="order-3 w-full lg:order-none lg:flex-1">
                <form role="search" onsubmit={(event) => event.preventDefault()} class="relative">
                    <label for="search" class="sr-only">Buscar productos</label>
                    <input
                        id="search"
                        type="search"
                        bind:value={query}
                        placeholder="Buscar en Inv. Malpartida"
                        class="h-11 w-full rounded-full border border-foreground/70 bg-card pr-24 pl-5 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 [&::-webkit-search-cancel-button]:hidden"
                    />
                    {#if query}
                        <button
                            type="button"
                            onclick={() => (query = '')}
                            class="absolute top-1/2 right-12 grid size-7 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-muted"
                            aria-label="Limpiar búsqueda"
                        >
                            <Icon name="x" class="size-4" />
                        </button>
                    {/if}
                    <button
                        type="submit"
                        class="absolute top-1/2 right-1 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-foreground text-background"
                        aria-label="Buscar"
                    >
                        <Icon name="search" class="size-4" />
                    </button>
                </form>
            </div>

            <div class="ml-auto flex items-center gap-4 lg:ml-0">
                <p class="hidden text-sm leading-tight text-foreground md:block">
                    <span class="block font-bold">Hola, vecino</span>
                    <span class="text-xs text-muted-foreground">Pide por WhatsApp</span>
                </p>
                <Link href="/carrito" class="relative text-foreground" aria-label={`Ver cotización: ${cartCount} productos`}>
                    <Icon name="shopping-bag" class="size-7" />
                    <span
                        class="absolute -top-1.5 -right-2 grid min-w-5 place-items-center rounded-full bg-accent px-1 text-[11px] font-bold text-accent-foreground"
                    >
                        {cartCount}
                    </span>
                </Link>
            </div>
        </div>

        <div class="border-t border-border">
            <div class="mx-auto flex max-w-7xl items-center gap-2 px-4 py-2 text-sm text-foreground">
                <Icon name="map-pin" class="size-4 text-primary" />
                <span class="min-w-0 truncate"><strong>Calle Brasil con 28 de Julio</strong>, San Martín - Pangoa</span>
                <span class="ml-auto hidden shrink-0 text-xs text-muted-foreground md:inline">
                    Delivery gratis desde S/ 80 en San Martín de Pangoa
                </span>
            </div>
        </div>
    </header>
</div>
