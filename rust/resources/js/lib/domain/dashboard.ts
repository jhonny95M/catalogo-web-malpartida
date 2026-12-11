import type { Bucket, RangeKey } from './date-range';
import { startOfMonth, todayInLima } from './date-range';
import type { Category } from './products';

export type SeriesPoint = { key: string; label: string; cash: number; yape: number };
export type TopProduct = {
    id: number | null;
    name: string;
    image: string | null;
    units: number;
    revenue: number;
    category: Category;
    share: number;
};
export type LowStockItem = { variantId: number; name: string; label: string; stock: number; category: Category };

export type DashboardData = {
    summary: { tickets: number; total: number; cash: number; yape: number };
    previousTotal: number;
    discounts: { total: number; routes: number; surcharges: number };
    series: SeriesPoint[];
    topProducts: TopProduct[];
    lowStock: { items: LowStockItem[]; low: number; out: number };
};

export type DashboardQuery = { range: RangeKey; from?: string; to?: string };

export const CHART_TITLES: Record<Bucket, string> = {
    day: 'Ventas por día',
    week: 'Ventas por semana',
    month: 'Ventas por mes',
};

export const RANGE_OPTIONS: { key: RangeKey; label: string }[] = [
    { key: 'week', label: 'Esta Semana' },
    { key: 'month', label: 'Este Mes' },
    { key: 'custom', label: 'Personalizado' },
];

/** URL query of a range tab; "Personalizado" starts on the current month to date. */
export function rangeQuery(key: RangeKey, today = todayInLima()): DashboardQuery {
    if (key !== 'custom') return { range: key };
    return { range: 'custom', from: startOfMonth(today), to: today };
}

export function dashboardUrl(query: DashboardQuery) {
    return `/dashboard?${new URLSearchParams(query).toString()}`;
}

/** Applying the custom form sends both dates as typed; the server validates and clamps them. */
export function customRangeQuery(from: string, to: string): DashboardQuery {
    return { range: 'custom', from, to };
}

function percent(part: number, total: number) {
    return total > 0 ? Math.round((part / total) * 100) : 0;
}

/** Figures shown by the four KPI cards. `change` is null when there is no previous period to compare with. */
export function kpis(data: DashboardData) {
    const { summary, discounts, lowStock } = data;
    const paid = summary.cash + summary.yape;
    const cashPct = percent(summary.cash, paid);
    const change = data.previousTotal > 0 ? ((summary.total - data.previousTotal) / data.previousTotal) * 100 : null;
    return {
        cashPct,
        yapePct: paid > 0 ? 100 - cashPct : 0,
        avgTicket: summary.tickets > 0 ? summary.total / summary.tickets : 0,
        alerts: lowStock.low + lowStock.out,
        discountPct: percent(discounts.total, summary.total + discounts.total),
        change,
        changeLabel: `${Math.abs(change ?? 0).toFixed(1)}%`,
    };
}

export function plural(count: number, one: string, many: string) {
    return count === 1 ? `1 ${one}` : `${count} ${many}`;
}

/** The period with the highest sales, or null when nothing sold. */
export function bestPeriod(series: SeriesPoint[]) {
    return series.reduce<SeriesPoint | null>(
        (top, point) => (point.cash + point.yape > (top ? top.cash + top.yape : 0) ? point : top),
        null,
    );
}

const STEPS = [1, 2, 2.5, 5, 10];

/** Y-axis ticks from 0 on a round step (1, 2, 2.5 or 5 × 10ⁿ) with about four intervals. */
export function niceTicks(max: number): number[] {
    if (max <= 0) return [0, 1, 2, 3, 4];
    const raw = max / 4;
    const magnitude = 10 ** Math.floor(Math.log10(raw));
    const step = (STEPS.find((s) => s * magnitude >= raw) ?? 10) * magnitude;
    const count = Math.ceil(max / step);
    return Array.from({ length: count + 1 }, (_, i) => i * step);
}

export function compactSoles(value: number) {
    return value >= 1000 ? `S/ ${(value / 1000).toFixed(1)}k` : `S/ ${value}`;
}
