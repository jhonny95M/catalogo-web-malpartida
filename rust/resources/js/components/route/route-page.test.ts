import { describe, expect, it } from 'vite-plus/test';
import { computeClosing, formatDifference } from '@/lib/domain/route-closing';
import { makeProducts } from '@/lib/testing/fixtures';
import {
    applyTemplate,
    clampReturned,
    closingPayload,
    defaultTab,
    differenceReason,
    dispatchPayload,
    dispatchRows,
    dispatchSummary,
    filterRows,
    paymentStatus,
    setQuantity,
    TEMPLATES,
    type ActiveRoute,
} from './route-page';

const activeRoute: ActiveRoute = {
    id: 5,
    name: 'Ruta Belén',
    createdAt: '2026-10-30T13:00:00.000Z',
    items: [
        {
            id: 1,
            variantId: 11,
            productName: 'Hilo de coser 100 m',
            variantLabel: 'Blanco',
            unitPrice: 2.5,
            quantityOut: 10,
        },
        { id: 2, variantId: 21, productName: 'Ron Cartavio', variantLabel: '750 ml', unitPrice: 28, quantityOut: 4 },
    ],
};

const kit = (name: string) => TEMPLATES.find((t) => t.name === name)!;

describe('tabs', () => {
    it('opens on dispatch without an active route and on closing when a route is out', () => {
        expect(defaultTab(null, null)).toBe('salida');
        expect(defaultTab(null, activeRoute)).toBe('cierre');
        expect(defaultTab('salida', activeRoute)).toBe('salida');
    });
});

describe('dispatch', () => {
    const rows = dispatchRows(makeProducts());

    it('loads a kit and sends the route out with its lines', () => {
        const quantities = applyTemplate({}, rows, kit('Kit Licores'));
        const summary = dispatchSummary(rows, quantities);

        expect(summary.totalUnits).toBe(3);
        expect(summary.totalValue).toBe(84);
        expect(dispatchPayload('Ruta Belén', summary.selected, quantities)).toEqual({
            name: 'Ruta Belén',
            lines: [{ variantId: 21, quantity: 3 }],
        });
    });

    it('never loads more than the stock and skips sold-out variants', () => {
        const twice = applyTemplate(applyTemplate({}, rows, kit('Kit Licores')), rows, kit('Kit Licores'));
        expect(twice).toEqual({ 21: 5 });
        expect(applyTemplate({}, rows, kit('Kit Mercería'))).toEqual({ 11: 5 });
    });

    it('drops a line set to zero and searches without accents', () => {
        expect(setQuantity({ 11: 2 }, 11, 0)).toEqual({});
        expect(filterRows(rows, 'merceria').map((r) => r.variantId)).toEqual([11, 12]);
    });
});

describe('closing', () => {
    const base = { returned: {}, collectedInput: null, cashInput: null, yapeInput: '' };

    it('blocks closing while the payment breakdown does not add up', () => {
        const c = computeClosing(activeRoute.items, { ...base, cashInput: '100' });
        expect(c.paymentsMatch).toBe(false);
        expect(paymentStatus(c)).toBe('No cuadra: faltan S/ 37.00 para llegar a S/ 137.00');
    });

    it('closes the route with returns, real total and payment split', () => {
        const returned = { 1: 4 };
        const c = computeClosing(activeRoute.items, { ...base, returned, collectedInput: '120', yapeInput: '20' });

        expect(`${formatDifference(c.difference)} (${differenceReason(c.difference)})`).toBe(
            '-S/ 7.00 (Descuento especial)',
        );
        expect(paymentStatus(c)).toBe('Cuadra: S/ 100.00 + S/ 20.00 = S/ 120.00');
        expect(closingPayload(activeRoute, c, returned)).toEqual({
            routeId: 5,
            collectedTotal: 120,
            cashAmount: 100,
            yapeAmount: 20,
            returns: [
                { itemId: 1, returned: 4 },
                { itemId: 2, returned: 0 },
            ],
        });
    });

    it('clamps typed returns to what went out', () => {
        expect(clampReturned('12', 10)).toBe(10);
        expect(clampReturned('-1', 10)).toBe(0);
        expect(clampReturned('', 10)).toBe(0);
        expect(differenceReason(0.5)).toBe('Ajuste por redondeo');
        expect(differenceReason(0)).toBe('Sin diferencia');
    });
});
