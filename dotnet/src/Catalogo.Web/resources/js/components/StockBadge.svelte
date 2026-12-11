<script lang="ts">
    import type { StockStatus } from '@/lib/domain/products';

    const STOCK_STYLES: Record<StockStatus, { label: string; className: string }> = {
        in: { label: 'En Stock', className: 'bg-success text-white' },
        low: { label: 'Pocas Unidades', className: 'bg-warning text-warning-foreground' },
        out: { label: 'Agotado', className: 'bg-foreground text-background' },
    };

    let { status, class: className = '' }: { status: StockStatus; class?: string } = $props();

    const style = $derived(STOCK_STYLES[status]);
</script>

<span
    class={[
        'inline-flex items-center rounded-sm px-1.5 py-0.5 text-[10px] font-bold tracking-wide uppercase',
        style.className,
        className,
    ]}
>
    {style.label}
</span>
