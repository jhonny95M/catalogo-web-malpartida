import { describe, expect, it } from 'vite-plus/test';
import {
    bestPeriod,
    CHART_TITLES,
    compactSoles,
    customRangeQuery,
    dashboardUrl,
    kpis,
    niceTicks,
    plural,
    rangeQuery,
    type DashboardData,
} from './dashboard';
import { formatPrice } from './products';

function makeData(overrides: Partial<DashboardData> = {}): DashboardData {
    return {
        summary: { tickets: 4, total: 200, cash: 150, yape: 50 },
        previousTotal: 160,
        discounts: { total: 7, routes: 1, surcharges: 0 },
        series: [
            { key: '2026-10-26', label: 'lun. 26', cash: 100, yape: 20 },
            { key: '2026-10-27', label: 'mar. 27', cash: 50, yape: 30 },
        ],
        topProducts: [
            {
                id: 2,
                name: 'Ron Cartavio',
                category: 'Licores',
                image: '/products/ron.png',
                units: 5,
                revenue: 140,
                share: 0.7,
            },
            {
                id: 1,
                name: 'Hilo de coser 100 m',
                category: 'Mercería',
                image: null,
                units: 24,
                revenue: 60,
                share: 0.3,
            },
        ],
        lowStock: {
            items: [{ variantId: 21, name: 'Ron Cartavio', label: '750 ml', stock: 5, category: 'Licores' }],
            low: 1,
            out: 2,
        },
        ...overrides,
    };
}

describe('niceTicks', () => {
    it('returns 0..max on round steps covering the largest value', () => {
        expect(niceTicks(0)).toEqual([0, 1, 2, 3, 4]);
        expect(niceTicks(137)).toEqual([0, 50, 100, 150]);
        expect(niceTicks(980)).toEqual([0, 250, 500, 750, 1000]);
        expect(niceTicks(4200)).toEqual([0, 2000, 4000, 6000]);
    });
});

describe('compactSoles', () => {
    it('abbreviates thousands', () => {
        expect(compactSoles(500)).toBe('S/ 500');
        expect(compactSoles(2500)).toBe('S/ 2.5k');
    });
});

describe('kpis', () => {
    it('computes the change, payment split, discount share, alerts and average ticket', () => {
        const k = kpis(makeData());
        expect(k.change).toBe(25);
        expect(k.changeLabel).toBe('25.0%');
        expect(k.cashPct).toBe(75);
        expect(k.yapePct).toBe(25);
        expect(k.discountPct).toBe(3);
        expect(k.alerts).toBe(3);
        expect(formatPrice(k.avgTicket)).toBe('S/ 50.00');
    });

    it('has no change without a previous period and no split without payments', () => {
        const k = kpis(makeData({ previousTotal: 0, summary: { tickets: 0, total: 0, cash: 0, yape: 0 } }));
        expect(k.change).toBeNull();
        expect(k.cashPct).toBe(0);
        expect(k.yapePct).toBe(0);
        expect(k.avgTicket).toBe(0);
    });

    it('shows a drop as an absolute percentage', () => {
        expect(kpis(makeData({ previousTotal: 400 })).changeLabel).toBe('50.0%');
    });
});

describe('plural', () => {
    it('words the KPI counters like the reference', () => {
        expect(plural(1, 'ruta cerrada con rebaja', 'rutas cerradas con rebaja')).toBe('1 ruta cerrada con rebaja');
        expect(plural(4, 'venta registrada', 'ventas registradas')).toBe('4 ventas registradas');
    });
});

describe('sales chart header', () => {
    it('titles the chart by bucket and picks the best period', () => {
        expect(CHART_TITLES.day).toBe('Ventas por día');
        expect(bestPeriod(makeData().series)?.label).toBe('lun. 26');
        expect(bestPeriod([{ key: 'k', label: 'x', cash: 0, yape: 0 }])).toBeNull();
    });
});

describe('range navigation', () => {
    it('links each tab to its query; custom starts on the month to date', () => {
        expect(dashboardUrl(rangeQuery('month'))).toBe('/dashboard?range=month');
        expect(rangeQuery('custom', '2026-10-30')).toEqual({ range: 'custom', from: '2026-10-01', to: '2026-10-30' });
    });

    it('applies a custom date range through the URL', () => {
        expect(dashboardUrl(customRangeQuery('2026-10-05', '2026-10-30'))).toBe(
            '/dashboard?range=custom&from=2026-10-05&to=2026-10-30',
        );
    });
});
