<script module lang="ts">
    export { default as layout } from '@/layouts/AppLayout.svelte';
</script>

<script lang="ts">
    import BrandLogo from '@/components/BrandLogo.svelte';
    import ThemeToggle from '@/components/ThemeToggle.svelte';
</script>

<header class="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
    <div class="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 lg:px-6">
        <BrandLogo showTagline />
        <ThemeToggle />
    </div>
</header>
