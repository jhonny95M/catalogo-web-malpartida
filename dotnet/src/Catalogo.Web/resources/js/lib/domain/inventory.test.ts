import { describe, expect, it } from 'vite-plus/test';
import { makeProducts } from '../testing/fixtures';
import {
    entryBaseUnits,
    entryUnit,
    equivalent,
    filterInventory,
    findEntryVariant,
    defaultEntryVariantId,
    inventoryStats,
    productForm,
    productInput,
    type InventoryFilters,
} from './inventory';

const ALL: InventoryFilters = { query: '', category: 'Todos', onlyLow: false };
const rowCount = (products: ReturnType<typeof filterInventory>) => products.flatMap((p) => p.variants).length;

describe('inventoryStats', () => {
    it('summarizes products, units, variants to restock and inventory value', () => {
        expect(inventoryStats(makeProducts()).map((s) => `${s.label} ${s.value}`)).toEqual([
            'Productos 4',
            'Unidades en stock 35',
            'Variantes por reponer 3',
            'Valor del inventario S/ 215.00',
        ]);
        expect(inventoryStats(makeProducts()).map((s) => s.alert)).toEqual([false, false, true, false]);
    });
});

describe('equivalent', () => {
    it('shows whole packs or boxes plus loose units, or a dash when not sold that way', () => {
        expect(equivalent(30, 12)).toBe('2 + 6 u.');
        expect(equivalent(24, 12)).toBe('2');
        expect(equivalent(30, 1)).toBe('—');
    });
});

describe('filterInventory', () => {
    it('lists one row per variant, filterable by low stock and search', () => {
        const products = makeProducts();
        expect(rowCount(filterInventory(products, ALL))).toBe(4);
        expect(rowCount(filterInventory(products, { ...ALL, onlyLow: true }))).toBe(3);
        expect(rowCount(filterInventory(products, { ...ALL, query: 'coats' }))).toBe(2);
        expect(filterInventory(products, { ...ALL, category: 'Licores' }).map((p) => p.code)).toEqual(['RON-01']);
    });

    it('keeps products without variants only when not filtering by low stock', () => {
        const products = makeProducts();
        expect(filterInventory(products, ALL).map((p) => p.code)).toContain('VEL-01');
        expect(filterInventory(products, { ...ALL, onlyLow: true }).map((p) => p.code)).not.toContain('VEL-01');
    });
});

describe('stock entry', () => {
    it('defaults to the requested variant, else the first one', () => {
        const products = makeProducts();
        expect(defaultEntryVariantId(products, 21)).toBe(21);
        expect(defaultEntryVariantId(products)).toBe(11);
    });

    it('converts boxes to base units for the preview', () => {
        const hit = findEntryVariant(makeProducts(), 21)!;
        const unit = entryUnit(hit.product, 'Caja');
        const added = entryBaseUnits(hit.product, unit, '2');

        expect(unit).toBe('Caja');
        expect(added).toBe(24);
        expect(hit.variant.stock + added).toBe(29);
    });

    it('falls back to units when the product is not sold by that presentation', () => {
        const hit = findEntryVariant(makeProducts(), 21)!;
        expect(entryUnit(hit.product, 'Paquete')).toBe('Unidad');
        expect(entryBaseUnits(hit.product, 'Unidad', '0')).toBe(0);
    });
});

describe('product form', () => {
    it('builds the create body with the form defaults', () => {
        const form = productForm();
        form.code = 'MER-010';
        form.name = 'Hilo de algodón';
        form.brand = 'Sinfín';
        form.variants[0].label = 'Verde';
        form.variants[0].price = '3.5';
        form.variants[0].initialStock = '20';

        expect(productInput(form)).toEqual({
            code: 'MER-010',
            name: 'Hilo de algodón',
            brand: 'Sinfín',
            category: 'Mercería',
            variantType: 'Color',
            image: '/products/hilo.png',
            discount: null,
            packSize: 12,
            boxSize: 144,
            variants: [{ id: undefined, label: 'Verde', swatch: '#2f6b45', price: 3.5, initialStock: 20 }],
        });
    });

    it('edits an existing product without touching its stock', () => {
        const ron = makeProducts()[1];
        const form = productForm(ron);
        form.discount = '15';

        const input = productInput(form);
        expect(input.discount).toBe(15);
        expect(input.variants).toEqual([{ id: 21, label: '750 ml', swatch: null, price: 28, initialStock: 0 }]);
    });
});
