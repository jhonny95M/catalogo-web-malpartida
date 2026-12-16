import { computeClosing, toCents } from '@/lib/domain/route-closing';
import { formatPrice, type Category, type Product } from '@/lib/domain/products';
import { normalize } from '@/lib/domain/search';

export type ActiveRouteItem = {
    id: number;
    variantId: number;
    productName: string;
    variantLabel: string;
    unitPrice: number;
    quantityOut: number;
};

export type ActiveRoute = { id: number; name: string; createdAt: string; items: ActiveRouteItem[] };

export type RouteClosing = {
    routeId: number;
    saleId: number | null;
    total: number;
    systemTotal: number;
    cashAmount: number;
    yapeAmount: number;
    unitsSold: number;
    unitsReturned: number;
    paymentMethod: 'Efectivo' | 'Yape' | 'Mixto';
};

export type Tab = 'salida' | 'cierre';

/** Until the user picks a tab, open the closing when a route is out. */
export function defaultTab(chosen: Tab | null, activeRoute: ActiveRoute | null): Tab {
    return chosen ?? (activeRoute ? 'cierre' : 'salida');
}

export type Template = { name: string; category: Category; perVariant: number };

export const TEMPLATES: Template[] = [
    { name: 'Kit Librería', category: 'Librería', perVariant: 5 },
    { name: 'Kit Licores', category: 'Licores', perVariant: 3 },
    { name: 'Kit Mercería', category: 'Mercería', perVariant: 5 },
    { name: 'Kit Varios', category: 'Varios', perVariant: 4 },
];

export type DispatchRow = {
    variantId: number;
    productName: string;
    variantLabel: string;
    price: number;
    stock: number;
    category: Category;
    brand: string;
};

export type Quantities = Record<number, number>;

export function dispatchRows(products: Product[]): DispatchRow[] {
    return products.flatMap((p) =>
        p.variants.map((v) => ({
            variantId: v.id,
            productName: p.name,
            variantLabel: v.label,
            price: v.price,
            stock: v.stock,
            category: p.category,
            brand: p.brand,
        })),
    );
}

export function filterRows(rows: DispatchRow[], query: string) {
    const q = normalize(query.trim());
    if (!q) return rows;
    return rows.filter((r) => normalize(`${r.productName} ${r.variantLabel} ${r.brand} ${r.category}`).includes(q));
}

export function setQuantity(quantities: Quantities, variantId: number, value: number): Quantities {
    const next = { ...quantities };
    if (value <= 0) delete next[variantId];
    else next[variantId] = value;
    return next;
}

/** Adds the kit's units to every in-stock variant of its category, never beyond the stock. */
export function applyTemplate(quantities: Quantities, rows: DispatchRow[], template: Template): Quantities {
    const next = { ...quantities };
    for (const r of rows) {
        if (r.category !== template.category || r.stock <= 0) continue;
        next[r.variantId] = Math.min(r.stock, (next[r.variantId] ?? 0) + template.perVariant);
    }
    return next;
}

export function dispatchSummary(rows: DispatchRow[], quantities: Quantities) {
    const selected = rows.filter((r) => (quantities[r.variantId] ?? 0) > 0);
    return {
        selected,
        totalUnits: selected.reduce((sum, r) => sum + quantities[r.variantId], 0),
        totalValue: selected.reduce((sum, r) => sum + quantities[r.variantId] * r.price, 0),
    };
}

export function dispatchPayload(name: string, selected: DispatchRow[], quantities: Quantities) {
    return { name, lines: selected.map((r) => ({ variantId: r.variantId, quantity: quantities[r.variantId] })) };
}

/** Clamps a typed return to 0..max; anything unparsable counts as 0. */
export function clampReturned(raw: string, max: number) {
    const n = Number.parseInt(raw, 10);
    return Number.isFinite(n) ? Math.min(Math.max(n, 0), max) : 0;
}

type Closing = ReturnType<typeof computeClosing>;

export function paymentStatus(c: Closing) {
    if (c.paymentsMatch) return `Cuadra: ${formatPrice(c.cash)} + ${formatPrice(c.yape)} = ${formatPrice(c.collected)}`;
    return c.paymentGap > 0
        ? `No cuadra: faltan ${formatPrice(c.paymentGap)} para llegar a ${formatPrice(c.collected)}`
        : `No cuadra: sobran ${formatPrice(Math.abs(c.paymentGap))} sobre ${formatPrice(c.collected)}`;
}

export function differenceReason(difference: number) {
    const cents = toCents(difference);
    return cents < 0 ? 'Descuento especial' : cents > 0 ? 'Ajuste por redondeo' : 'Sin diferencia';
}

export function closingPayload(route: ActiveRoute, c: Closing, returned: Quantities) {
    return {
        routeId: route.id,
        collectedTotal: c.collected,
        cashAmount: c.cash,
        yapeAmount: c.yape,
        returns: route.items.map((i) => ({ itemId: i.id, returned: returned[i.id] ?? 0 })),
    };
}

export function startedAt(createdAt: string) {
    return new Date(createdAt).toLocaleTimeString('es-PE', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'America/Lima',
    });
}
