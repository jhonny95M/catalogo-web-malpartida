import { setLineQuantity, switchLineUnit, type CartLine } from './domain/cart';
import type { Product, SaleUnit } from './domain/products';

// Module state survives Inertia visits, so the catalog, cart page and navigation badge share one cart.
let lines = $state.raw<CartLine[]>([]);
const count = $derived(lines.reduce((sum, line) => sum + line.quantity, 0));

/** In-memory quote cart, like the Angular `CartService`. */
export const cart = {
    get lines(): readonly CartLine[] {
        return lines;
    },
    get count() {
        return count;
    },
    setQuantity(variantId: number, unit: SaleUnit, quantity: number) {
        lines = setLineQuantity(lines, variantId, unit, quantity);
    },
    changeUnit(products: Product[], variantId: number, from: SaleUnit, to: SaleUnit) {
        lines = switchLineUnit(lines, products, variantId, from, to);
    },
    clear() {
        lines = [];
    },
};
