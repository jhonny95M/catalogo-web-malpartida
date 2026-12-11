<script lang="ts">
    import { Link, router } from '@inertiajs/svelte';
    import Icon from '@/components/Icon.svelte';
    import { customRangeQuery, dashboardUrl, RANGE_OPTIONS, rangeQuery } from '@/lib/domain/dashboard';
    import { formatRangeLabel, type DateRange } from '@/lib/domain/date-range';

    let { range }: { range: DateRange } = $props();

    const options = RANGE_OPTIONS.map((o) => ({ ...o, href: dashboardUrl(rangeQuery(o.key)) }));
    const label = $derived(formatRangeLabel(range.from, range.to));

    /** Same contract as the GET form of the other apps: the server validates and clamps from/to. */
    function apply(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        router.get('/dashboard', customRangeQuery(String(form.get('from')), String(form.get('to'))));
    }
</script>

<section
    aria-label="Filtro de fechas"
    class="flex flex-col gap-4 rounded-2xl border border-border bg-card p-4 shadow-sm md:flex-row md:items-center md:justify-between"
>
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center">
        <nav aria-label="Periodo" class="inline-flex w-full rounded-xl bg-muted p-1 sm:w-auto">
            {#each options as option (option.key)}
                <Link
                    href={option.href}
                    aria-current={option.key === range.key ? 'page' : undefined}
                    class={[
                        'flex-1 rounded-lg px-4 py-2 text-center text-sm font-semibold whitespace-nowrap transition sm:flex-none',
                        option.key === range.key
                            ? 'bg-card text-foreground shadow-sm'
                            : 'text-muted-foreground hover:text-foreground',
                    ]}
                >
                    {option.label}
                </Link>
            {/each}
        </nav>
        <p class="flex items-center gap-2 text-sm text-muted-foreground">
            <Icon name="calendar-days" class="size-4" />
            <span class="font-medium text-foreground">{label}</span>
        </p>
    </div>

    {#if range.key === 'custom'}
        <form onsubmit={apply} class="flex flex-wrap items-end gap-3">
            <label class="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                Desde
                <input
                    type="date"
                    name="from"
                    value={range.from}
                    max={range.to}
                    class="h-10 rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                />
            </label>
            <label class="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                Hasta
                <input
                    type="date"
                    name="to"
                    value={range.to}
                    class="h-10 rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                />
            </label>
            <button
                type="submit"
                class="h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90"
            >
                Aplicar
            </button>
        </form>
    {/if}
</section>
