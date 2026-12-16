<script lang="ts">
    import { Link } from '@inertiajs/svelte';
    import Icon from '../Icon.svelte';
    import type { ResolvedLine } from '@/lib/domain/cart';
    import { formatPrice } from '@/lib/domain/products';
    import { buildWhatsAppMessage, whatsappUrl } from '@/lib/domain/quote';

    let { lines, count, total }: { lines: ResolvedLine[]; count: number; total: number } = $props();

    const empty = $derived(count === 0);
    const href = $derived(whatsappUrl(buildWhatsAppMessage(lines, total)));
    const summary = $derived.by(() => {
        if (empty) return 'Tu pedido está vacío';
        const n = lines.length;
        return `${n} ${n === 1 ? 'producto' : 'productos'} · Ver cotización`;
    });
</script>

<div
    data-testid="order-bar"
    class="pointer-events-none fixed inset-x-0 bottom-16 z-30 block bg-gradient-to-t from-background via-background/90 to-transparent px-3 pt-6 pb-3 lg:bottom-0 lg:left-24 lg:pb-5"
>
    <div class="pointer-events-auto mx-auto flex max-w-2xl items-center gap-2 rounded-2xl bg-card p-2 shadow-lg ring-1 ring-border">
        <Link href="/carrito" class="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-1 transition hover:bg-muted">
            <span
                class="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-bold text-primary tabular-nums"
            >
                {count}
            </span>
            <span class="flex min-w-0 flex-col leading-tight">
                <span class="truncate text-xs text-muted-foreground">{summary}</span>
                <span class="text-base font-bold text-foreground tabular-nums">{formatPrice(total)}</span>
            </span>
            <Icon name="chevron-right" class="ml-auto size-4 shrink-0 text-muted-foreground" />
        </Link>
        {#if empty}
            <span
                aria-disabled="true"
                class="flex h-12 shrink-0 cursor-not-allowed items-center gap-2 rounded-xl bg-muted px-4 text-sm font-bold text-muted-foreground"
            >
                <Icon name="message-circle" class="size-5" />
                Pedir por WhatsApp
            </span>
        {:else}
            <a
                {href}
                target="_blank"
                rel="noopener noreferrer"
                class="flex h-12 shrink-0 items-center gap-2 rounded-xl bg-whatsapp px-4 text-sm font-bold text-white transition hover:brightness-95 active:scale-[0.99]"
            >
                <Icon name="message-circle" class="size-5" />
                Pedir por WhatsApp
            </a>
        {/if}
    </div>
</div>
