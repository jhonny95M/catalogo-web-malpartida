<script lang="ts">
    import Icon from '@/components/Icon.svelte';

    /** Large touch-friendly stepper; reports values already clamped to 0..max. */
    let { value, max, label, onchange }: { value: number; max: number; label: string; onchange: (value: number) => void } =
        $props();

    function emit(next: number) {
        onchange(Math.min(max, Math.max(0, next)));
    }

    function onInput(event: Event & { currentTarget: HTMLInputElement }) {
        const next = Number.parseInt(event.currentTarget.value, 10);
        emit(Number.isNaN(next) ? 0 : next);
    }
</script>

<div class="flex items-center gap-1.5">
    <button
        type="button"
        onclick={() => emit(value - 1)}
        disabled={value <= 0}
        class="grid size-12 place-items-center rounded-2xl bg-muted text-foreground active:scale-95 disabled:opacity-40"
        aria-label={`Quitar una unidad de ${label}`}
    >
        <Icon name="minus" class="size-5" />
    </button>
    <input
        type="number"
        inputmode="numeric"
        min="0"
        {max}
        {value}
        onfocus={(event) => event.currentTarget.select()}
        oninput={onInput}
        aria-label={`Cantidad de ${label}`}
        class="h-12 w-14 [appearance:textfield] rounded-2xl border border-input bg-background text-center text-lg font-bold text-foreground tabular-nums outline-none focus:border-primary [&::-webkit-inner-spin-button]:appearance-none"
    />
    <button
        type="button"
        onclick={() => emit(value + 1)}
        disabled={value >= max}
        class="grid size-12 place-items-center rounded-2xl bg-primary text-primary-foreground active:scale-95 disabled:opacity-40"
        aria-label={`Agregar una unidad de ${label}`}
    >
        <Icon name="plus" class="size-5" />
    </button>
</div>
