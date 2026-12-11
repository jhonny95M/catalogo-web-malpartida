<script lang="ts">
    import Icon from '@/components/Icon.svelte';
    import type { IconName } from '@/lib/icons';
    import type { InventoryStat } from '@/lib/domain/inventory';

    const ICON_BY_STAT: Record<InventoryStat['key'], IconName> = {
        products: 'boxes',
        units: 'package-open',
        restock: 'triangle-alert',
        value: 'trending-up',
    };

    /** Icon of an inventory summary card. */
    let { stat, class: className = '' }: { stat: InventoryStat['key']; class?: string } = $props();
</script>

<Icon name={ICON_BY_STAT[stat]} class={className} />
