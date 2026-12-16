<script lang="ts">
    import BrandMark from './BrandMark.svelte';

    let { showTagline = false }: { showTagline?: boolean } = $props();
</script>

<span class="flex items-center gap-2.5">
    <BrandMark />
    <span class="flex flex-col leading-none">
        <span class="flex items-baseline gap-1">
            <span class="text-sm font-semibold text-foreground/70">Inv.</span>
            <span class="font-serif text-xl font-black tracking-tight text-brand-ink lg:text-2xl">Malpartida</span>
        </span>
        {#if showTagline}
            <span class="mt-1 text-[10px] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
                Mercería · Librería · Licores
            </span>
        {/if}
    </span>
</span>
