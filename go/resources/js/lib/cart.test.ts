import { beforeEach, describe, expect, it } from 'vite-plus/test';
import type { Product } from './domain/products';
import { cart } from './cart.svelte';

const product: Product = {
    id: 1,
    code: 'HIL-01',
    name: 'Hilo',
    brand: 'Coats',
    category: 'Mercería',
    image: null,
    variantType: 'Color',
    variants: [{ id: 10, label: 'Blanco', swatch: null, price: 2.5, stock: 30 }],
    discount: null,
    rating: 0,
    reviews: 0,
    delivery: null,
    packSize: 10,
    boxSize: 1,
};

describe('cart', () => {
    beforeEach(() => {
        cart.clear();
    });

    it('starts empty', () => {
        expect(cart.lines).toEqual([]);
        expect(cart.count).toBe(0);
    });

    it('adds, updates and removes lines by quantity, counting units', () => {
        cart.setQuantity(10, 'Unidad', 3);
        cart.setQuantity(10, 'Paquete', 2);
        expect(cart.count).toBe(5);

        cart.setQuantity(10, 'Unidad', 1);
        expect(cart.lines).toEqual([
            { variantId: 10, unit: 'Unidad', quantity: 1 },
            { variantId: 10, unit: 'Paquete', quantity: 2 },
        ]);

        cart.setQuantity(10, 'Paquete', 0);
        expect(cart.lines).toEqual([{ variantId: 10, unit: 'Unidad', quantity: 1 }]);
    });

    it('switches a line unit within available stock', () => {
        cart.setQuantity(10, 'Unidad', 2);
        cart.changeUnit([product], 10, 'Unidad', 'Paquete');
        expect(cart.lines).toEqual([{ variantId: 10, unit: 'Paquete', quantity: 2 }]);
    });

    it('clears all lines', () => {
        cart.setQuantity(10, 'Unidad', 2);
        cart.clear();
        expect(cart.lines).toEqual([]);
    });
});
