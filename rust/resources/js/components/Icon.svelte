<script lang="ts">
    import { ICONS, type IconName } from '@/lib/icons';

    let { name, class: className = '' }: { name: IconName; class?: string } = $props();
</script>

<svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    class={className}
>
    {#each ICONS[name] as [tag, attrs], index (index)}
        <svelte:element this={tag} {...attrs} />
    {/each}
</svg>
