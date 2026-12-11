import { describe, expect, it } from 'vite-plus/test';
import { computeClosing, formatDifference, parseMoney, type ClosingInputs } from './route-closing';

const items = [
    { id: 1, quantityOut: 10, unitPrice: 2.5 },
    { id: 2, quantityOut: 4, unitPrice: 28 },
];
const base: ClosingInputs = { returned: {}, collectedInput: null, cashInput: null, yapeInput: '' };

describe('parseMoney', () => {
    it('accepts comma decimals and rounds to cents; invalid or negative is 0', () => {
        expect(parseMoney('12,5')).toBe(12.5);
        expect(parseMoney('3.456')).toBe(3.46);
        expect(parseMoney('-3')).toBe(0);
        expect(parseMoney('abc')).toBe(0);
    });
});

describe('computeClosing', () => {
    it('defaults to everything sold, paid in cash at the system total', () => {
        const c = computeClosing(items, base);
        expect(c.totalOut).toBe(14);
        expect(c.totalSold).toBe(14);
        expect(c.systemTotal).toBe(137);
        expect(c.collected).toBe(137);
        expect(c.cash).toBe(137);
        expect(c.yape).toBe(0);
        expect(c.difference).toBe(0);
        expect(c.paymentsMatch).toBe(true);
    });

    it('subtracts returned units from what was sold', () => {
        const c = computeClosing(items, { ...base, returned: { 1: 4 } });
        expect(c.rows[0]).toMatchObject({ back: 4, sold: 6, subtotal: 15 });
        expect(c.systemTotal).toBe(127);
    });

    it('derives cash from the collected total minus Yape until cash is typed', () => {
        const c = computeClosing(items, { ...base, collectedInput: '120', yapeInput: '20' });
        expect(c.difference).toBe(-17);
        expect(c.cash).toBe(100);
        expect(c.paymentsMatch).toBe(true);

        const typed = computeClosing(items, { ...base, collectedInput: '120', yapeInput: '20', cashInput: '90' });
        expect(typed.paymentGap).toBe(10);
        expect(typed.paymentsMatch).toBe(false);
    });
});

describe('formatDifference', () => {
    it('signs non-zero differences', () => {
        expect(formatDifference(0)).toBe('S/ 0.00');
        expect(formatDifference(2.5)).toBe('+S/ 2.50');
        expect(formatDifference(-17)).toBe('-S/ 17.00');
    });
});
