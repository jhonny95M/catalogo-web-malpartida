<script lang="ts">
    import { onMount, type Snippet } from 'svelte';
    import Icon from './Icon.svelte';

    /** Native modal dialog, opened on mount. Calls `onclose` when dismissed (close button, Esc or `close()`). */
    let {
        title,
        description,
        class: dialogClass = '',
        onclose,
        children,
    }: { title: string; description?: string; class?: string; onclose?: () => void; children: Snippet } = $props();

    const titleId = $props.id();
    let dialog: HTMLDialogElement;

    onMount(() => dialog.showModal());

    export function close() {
        dialog.close();
    }
</script>

<dialog
    bind:this={dialog}
    onclose={() => onclose?.()}
    aria-labelledby={titleId}
    class={[
        'm-auto max-h-[92dvh] w-[min(94vw,640px)] overflow-hidden rounded-2xl bg-card p-0 text-foreground shadow-2xl backdrop:bg-foreground/50',
        dialogClass,
    ]}
>
    <div class="flex max-h-[92dvh] flex-col">
        <div class="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
            <div>
                <h2 id={titleId} class="text-lg font-bold">{title}</h2>
                {#if description}
                    <p class="mt-0.5 text-sm text-muted-foreground">{description}</p>
                {/if}
            </div>
            <button
                type="button"
                onclick={close}
                class="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted"
                aria-label="Cerrar"
            >
                <Icon name="x" class="size-4" />
            </button>
        </div>
        <div class="overflow-y-auto">{@render children()}</div>
    </div>
</dialog>
