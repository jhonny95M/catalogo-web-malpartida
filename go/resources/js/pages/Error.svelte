<script module lang="ts">
    export { default as layout } from '@/layouts/AppLayout.svelte';
</script>

<script lang="ts">
    let { error }: { error: { status: number; message: string } } = $props();
</script>

<main class="flex min-h-dvh items-center justify-center px-6">
    <div class="flex items-center gap-4 text-muted-foreground">
        <span class="border-r border-border pr-4 text-lg font-medium text-foreground">{error.status}</span>
        <p class="text-sm">{error.message}</p>
    </div>
</main>
