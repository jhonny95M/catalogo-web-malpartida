<script lang="ts">
    import type { Snippet } from 'svelte';
    import AppNav from '@/components/AppNav.svelte';

    let { children }: { children: Snippet } = $props();
</script>

<AppNav />
<div class="min-h-dvh pb-16 lg:pb-0 lg:pl-24 print:p-0">
    {@render children()}
</div>
