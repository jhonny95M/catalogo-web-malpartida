import { describe, expect, it } from 'vite-plus/test';
import { makeProducts } from '../testing/fixtures';
import { cartTotals, resolveLines } from './cart';
import {
    addUnit,
    baseUnitsByVariant,
    canRegisterSale,
    colorOptions,
    brandOptions,
    customerDocLabel,
    isValidDoc,
    sanitizeDoc,
    saleInput,
    searchVariants,
    ticketNumber,
    type PosFilters,
} from './sale';

const ALL: PosFilters = { query: '', category: 'Todos', brand: 'Todas', color: 'Todos' };

describe('searchVariants', () => {
    it('lists one result per variant and filters by code, name, brand or variant', () => {
        const products = makeProducts();
        expect(searchVariants(products, ALL)).toHaveLength(4);

        const byCode = searchVariants(products, { ...ALL, query: 'ron-01' });
        expect(byCode.map((r) => r.product.name)).toEqual(['Ron Cartavio']);

        expect(searchVariants(products, { ...ALL, query: 'coats' })).toHaveLength(2);
        expect(searchVariants(products, { ...ALL, query: 'negro' }).map((r) => r.variant.id)).toEqual([12]);
    });

    it('filters by category, brand and color', () => {
        const products = makeProducts();
        expect(searchVariants(products, { ...ALL, category: 'Licores' }).map((r) => r.variant.id)).toEqual([21]);
        expect(searchVariants(products, { ...ALL, brand: 'Justus' }).map((r) => r.variant.id)).toEqual([31]);
        expect(searchVariants(products, { ...ALL, color: 'Blanco' }).map((r) => r.variant.id)).toEqual([11]);
    });

    it('offers sorted brands and the labels of color variants', () => {
        const products = makeProducts();
        expect(brandOptions(products)).toEqual(['Cartavio', 'Coats', 'Justus', 'Luz']);
        expect(colorOptions(products)).toEqual(['Blanco', 'Negro']);
    });
});

describe('addUnit', () => {
    it('adds tapped variants one unit at a time and totals them', () => {
        const products = makeProducts();
        const lines = addUnit(addUnit([], products, 21), products, 21);
        const resolved = resolveLines(lines, products);

        expect(lines).toEqual([{ variantId: 21, unit: 'Unidad', quantity: 2 }]);
        expect(cartTotals(resolved).total).toBe(56);
        expect(5 - (baseUnitsByVariant(resolved).get(21) ?? 0)).toBe(3);
    });

    it('never adds more units than the stock left', () => {
        const products = makeProducts();
        let lines = addUnit([], products, 21);
        for (let i = 0; i < 7; i++) lines = addUnit(lines, products, 21);
        expect(lines).toEqual([{ variantId: 21, unit: 'Unidad', quantity: 5 }]);
        expect(addUnit([], products, 12)).toEqual([]);
    });
});

describe('customer document', () => {
    it('keeps only up to 11 digits', () => {
        expect(sanitizeDoc('12a34-567890123')).toBe('12345678901');
    });

    it('accepts an empty document, a DNI or a RUC only', () => {
        expect(isValidDoc('')).toBe(true);
        expect(isValidDoc('12345678')).toBe(true);
        expect(isValidDoc('20601234567')).toBe(true);
        expect(isValidDoc('123')).toBe(false);
    });

    it('blocks the sale with an invalid DNI/RUC, no lines or a pending request', () => {
        expect(canRegisterSale({ pending: false, lineCount: 1, customerDoc: '123' })).toBe(false);
        expect(canRegisterSale({ pending: false, lineCount: 0, customerDoc: '' })).toBe(false);
        expect(canRegisterSale({ pending: true, lineCount: 1, customerDoc: '' })).toBe(false);
        expect(canRegisterSale({ pending: false, lineCount: 1, customerDoc: '12345678' })).toBe(true);
    });
});

describe('saleInput', () => {
    it('builds the POST /api/sales body', () => {
        expect(saleInput([{ variantId: 21, unit: 'Unidad', quantity: 1 }], 'Yape/Plin', '', '12345678')).toEqual({
            lines: [{ variantId: 21, unit: 'Unidad', quantity: 1 }],
            paymentMethod: 'Yape/Plin',
            customerName: '',
            customerDoc: '12345678',
        });
    });
});

describe('ticket', () => {
    it('numbers the receipt with six digits', () => {
        expect(`N° B001-${ticketNumber(42)}`).toBe('N° B001-000042');
    });

    it('labels an 8-digit document as DNI and an 11-digit one as RUC', () => {
        expect(customerDocLabel('12345678')).toBe('DNI');
        expect(customerDocLabel('20601234567')).toBe('RUC');
    });
});
