<script lang="ts">
    import Icon from './Icon.svelte';

    /**
     * Controlled quantity input: reports the requested quantity through `onchange` and lets the
     * parent decide the value (it may clamp or reject it).
     */
    let {
        value,
        max,
        label,
        size = 'md',
        onchange,
    }: { value: number; max: number; label: string; size?: 'sm' | 'md'; onchange: (quantity: number) => void } =
        $props();

    const box = $derived(size === 'sm' ? 'size-8' : 'size-9');

    function onInput(event: Event & { currentTarget: HTMLInputElement }) {
        const next = Number.parseInt(event.currentTarget.value, 10);
        if (!Number.isNaN(next)) onchange(Math.min(max, Math.max(0, next)));
    }
</script>

<div class="inline-flex items-center rounded-lg border border-border bg-card">
    <button
        type="button"
        onclick={() => onchange(value - 1)}
        class={['grid place-items-center rounded-l-lg text-foreground hover:bg-muted', box]}
        aria-label={`Disminuir cantidad de ${label}`}
    >
        <Icon name="minus" class="size-4" />
    </button>
    <input
        type="number"
        inputmode="numeric"
        min="0"
        {max}
        {value}
        oninput={onInput}
        aria-label={`Cantidad de ${label}`}
        class="h-8 w-11 [appearance:textfield] bg-transparent text-center text-sm font-bold text-foreground tabular-nums outline-none [&::-webkit-inner-spin-button]:appearance-none"
    />
    <button
        type="button"
        onclick={() => onchange(value + 1)}
        disabled={value >= max}
        class={['grid place-items-center rounded-r-lg text-foreground hover:bg-muted disabled:opacity-30', box]}
        aria-label={`Aumentar cantidad de ${label}`}
    >
        <Icon name="plus" class="size-4" />
    </button>
</div>
