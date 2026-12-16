<script lang="ts">
    import { Link, page } from '@inertiajs/svelte';
    import BrandMark from './BrandMark.svelte';
    import NavIcon from './NavIcon.svelte';
    import { cart } from '@/lib/cart.svelte';
    import { NAV_GROUPS, NAV_LINKS, isActive } from '@/lib/nav';
</script>

<aside
    class="fixed inset-y-0 left-0 z-40 hidden w-24 flex-col items-center bg-primary py-5 text-primary-foreground lg:flex print:hidden"
>
    <Link href="/" class="flex flex-col items-center gap-1.5" aria-label="Inversiones Malpartida, inicio">
        <BrandMark large />
        <span class="text-[10px] font-bold tracking-wider text-primary-foreground/90 uppercase">Malpartida</span>
    </Link>
    <nav aria-label="Principal" class="mt-8 flex w-full flex-1 flex-col gap-1 px-2">
        {#each NAV_GROUPS as group, index (group.name)}
            <div class={['flex flex-col gap-1', index > 0 && 'mt-3 border-t border-primary-foreground/15 pt-3']}>
                <p class="mb-1 text-center text-[10px] font-semibold tracking-widest text-primary-foreground/60 uppercase">
                    {group.name}
                </p>
                {#each group.links as link (link.href)}
                    {@const active = isActive(link.href, page.url)}
                    <Link
                        href={link.href}
                        aria-current={active ? 'page' : undefined}
                        class={[
                            'relative flex flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-[11px] font-medium transition',
                            active ? 'bg-primary-foreground text-primary' : 'text-primary-foreground/85 hover:bg-primary-foreground/10',
                        ]}
                    >
                        <NavIcon name={link.icon} class="size-5" />
                        {link.label}
                        {#if link.href === '/carrito' && cart.count > 0}
                            <span
                                data-testid="cart-count"
                                class="absolute top-1.5 right-2 grid min-w-5 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-foreground"
                            >
                                {cart.count}
                            </span>
                        {/if}
                    </Link>
                {/each}
            </div>
        {/each}
    </nav>
</aside>

<nav
    aria-label="Principal"
    class="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-6 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden"
>
    {#each NAV_LINKS as link (link.href)}
        {@const active = isActive(link.href, page.url)}
        <Link
            href={link.href}
            aria-current={active ? 'page' : undefined}
            class={[
                'relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium',
                active ? 'text-primary' : 'text-muted-foreground',
            ]}
        >
            <span class={['grid h-7 w-12 place-items-center rounded-full', active && 'bg-primary/10']}>
                <NavIcon name={link.icon} class="size-5" />
            </span>
            {link.label}
            {#if link.href === '/carrito' && cart.count > 0}
                <span
                    data-testid="cart-count"
                    class="absolute top-1 left-1/2 ml-2 grid min-w-5 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-foreground"
                >
                    {cart.count}
                </span>
            {/if}
        </Link>
    {/each}
</nav>
