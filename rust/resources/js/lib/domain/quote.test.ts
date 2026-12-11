import { describe, expect, it } from 'vite-plus/test';
import { makeProducts } from '../testing/fixtures';
import { cartTotals, resolveLines } from './cart';
import { buildWhatsAppMessage, whatsappUrl } from './quote';

describe('buildWhatsAppMessage', () => {
    it('lists each line with its presentation and subtotal, then the total', () => {
        const lines = resolveLines(
            [
                { variantId: 11, unit: 'Paquete', quantity: 2 },
                { variantId: 21, unit: 'Unidad', quantity: 1 },
            ],
            makeProducts(),
        );
        const message = buildWhatsAppMessage(lines, cartTotals(lines).total);

        expect(message).toBe(
            '¡Hola Inv. Malpartida! Quiero hacer el siguiente pedido:\n\n' +
                '• 2 x Hilo de coser 100 m (Color: Blanco) · Paquete x12 · S/ 60.00\n' +
                '• 1 x Ron Cartavio (Tamaño: 750 ml) · Unidad · S/ 28.00\n\n' +
                '*Total: S/ 88.00*',
        );
    });
});

describe('whatsappUrl', () => {
    it('targets the store number with the encoded message', () => {
        expect(whatsappUrl('Hola & chau')).toBe('https://wa.me/51965123456?text=Hola%20%26%20chau');
    });
});
