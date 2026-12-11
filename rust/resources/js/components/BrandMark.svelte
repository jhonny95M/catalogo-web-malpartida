<script lang="ts">
    let { large = false }: { large?: boolean } = $props();
</script>

<span
    aria-hidden="true"
    class={[
        'relative grid shrink-0 place-items-center rounded-xl bg-brand font-serif leading-none font-black text-brand-foreground shadow-md shadow-brand/30',
        large ? 'size-12 text-3xl ring-2 ring-primary-foreground/20' : 'size-10 text-2xl',
    ]}
>
    M<span class="absolute -top-1 -right-1 size-3 rounded-full bg-warning ring-2 ring-card"></span>
</span>
