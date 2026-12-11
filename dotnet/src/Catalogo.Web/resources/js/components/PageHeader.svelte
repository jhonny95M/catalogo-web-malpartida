<script lang="ts">
    import type { Snippet } from 'svelte';

    /** Page title band; pass action buttons with the `actions` snippet. */
    let {
        eyebrow,
        title,
        description,
        actions,
    }: { eyebrow: string; title: string; description?: string; actions?: Snippet } = $props();
</script>

<div class="block border-b border-border bg-card">
    <header class="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-4 px-4 py-5 lg:px-6">
        <div>
            <p class="text-xs font-bold tracking-widest text-accent uppercase">{eyebrow}</p>
            <h1 class="mt-0.5 text-2xl font-extrabold tracking-tight text-balance text-foreground lg:text-3xl">
                {title}
            </h1>
            {#if description}
                <p class="mt-1 max-w-2xl text-sm text-pretty text-muted-foreground">{description}</p>
            {/if}
        </div>
        <div class="flex flex-wrap items-center gap-2 empty:hidden">{@render actions?.()}</div>
    </header>
</div>
