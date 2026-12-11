import { maxQuantity, setLineQuantity, type CartLine, type ResolvedLine } from './cart';
import type { Category, Product, SaleUnit, Variant } from './products';
import { normalize } from './search';

export type PaymentMethod = 'Efectivo' | 'Yape/Plin';

export const PAYMENT_METHODS: PaymentMethod[] = ['Efectivo', 'Yape/Plin'];

export type SaleInput = {
    lines: CartLine[];
    paymentMethod: PaymentMethod;
    customerName: string;
    customerDoc: string;
};

export type SaleTicketItem = {
    productName: string;
    variantLabel: string;
    unit: SaleUnit;
    quantity: number;
    unitPrice: number;
    subtotal: number;
};

export type SaleTicket = {
    id: number;
    createdAt: string;
    customerName: string | null;
    customerDoc: string | null;
    paymentMethod: PaymentMethod;
    total: number;
    items: SaleTicketItem[];
};

export type PosFilters = { query: string; category: Category | 'Todos'; brand: string; color: string };

export type PosResult = { product: Product; variant: Variant };

const DOC_PATTERN = /^(\d{8}|\d{11})$/;

/** One result per variant matching the category, brand, color and free-text filters. */
export function searchVariants(products: Product[], { query, category, brand, color }: PosFilters): PosResult[] {
    const q = normalize(query.trim());
    return products.flatMap((p) =>
        p.variants
            .filter(
                (v) =>
                    (category === 'Todos' || p.category === category) &&
                    (brand === 'Todas' || p.brand === brand) &&
                    (color === 'Todos' || (p.variantType === 'Color' && v.label === color)) &&
                    (!q || normalize(`${p.code} ${p.name} ${p.brand} ${v.label}`).includes(q)),
            )
            .map((v) => ({ product: p, variant: v })),
    );
}

export function brandOptions(products: Product[]) {
    return [...new Set(products.map((p) => p.brand))].sort();
}

export function colorOptions(products: Product[]) {
    return [
        ...new Set(products.filter((p) => p.variantType === 'Color').flatMap((p) => p.variants.map((v) => v.label))),
    ].sort();
}

/** Base units of each variant already in the sale. */
export function baseUnitsByVariant(lines: ResolvedLine[]) {
    const map = new Map<number, number>();
    for (const line of lines) map.set(line.variantId, (map.get(line.variantId) ?? 0) + line.baseUnits);
    return map;
}

/** Adds one loose unit of a variant while stock allows it. */
export function addUnit(lines: CartLine[], products: Product[], variantId: number) {
    const current = lines.find((l) => l.variantId === variantId && l.unit === 'Unidad')?.quantity ?? 0;
    const max = maxQuantity(lines, products, variantId, 'Unidad');
    return current < max ? setLineQuantity(lines, variantId, 'Unidad', current + 1) : lines;
}

export function sanitizeDoc(value: string) {
    return value.replace(/\D/g, '').slice(0, 11);
}

/** Empty, an 8-digit DNI or an 11-digit RUC. */
export function isValidDoc(doc: string) {
    return !doc || DOC_PATTERN.test(doc);
}

export function canRegisterSale({
    pending,
    lineCount,
    customerDoc,
}: {
    pending: boolean;
    lineCount: number;
    customerDoc: string;
}) {
    return !pending && lineCount > 0 && isValidDoc(customerDoc);
}

export function saleInput(
    lines: CartLine[],
    paymentMethod: PaymentMethod,
    customerName: string,
    customerDoc: string,
): SaleInput {
    return { lines, paymentMethod, customerName, customerDoc };
}

export function ticketNumber(id: number) {
    return String(id).padStart(6, '0');
}

export function customerDocLabel(doc: string) {
    return doc.length === 11 ? 'RUC' : 'DNI';
}

export function ticketDate(createdAt: string) {
    return new Date(createdAt).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' });
}
