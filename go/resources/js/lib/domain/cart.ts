import { unitFactor, type Product, type SaleUnit, type Variant } from './products';

export type CartLine = { variantId: number; unit: SaleUnit; quantity: number };

export type ResolvedLine = CartLine & {
    key: string;
    product: Product;
    variant: Variant;
    factor: number;
    unitPrice: number;
    subtotal: number;
    baseUnits: number;
};

export function roundMoney(value: number) {
    return Math.round(value * 100) / 100;
}

function findVariant(products: Product[], variantId: number) {
    for (const product of products) {
        const variant = product.variants.find((v) => v.id === variantId);
        if (variant) return { product, variant };
    }
    return null;
}

export function resolveLines(lines: CartLine[], products: Product[]): ResolvedLine[] {
    return lines.flatMap((line) => {
        const hit = findVariant(products, line.variantId);
        if (!hit) return [];
        const factor = unitFactor(hit.product, line.unit);
        const unitPrice = roundMoney(hit.variant.price * factor);
        return [
            {
                ...line,
                key: `${line.variantId}:${line.unit}`,
                product: hit.product,
                variant: hit.variant,
                factor,
                unitPrice,
                subtotal: roundMoney(unitPrice * line.quantity),
                baseUnits: factor * line.quantity,
            },
        ];
    });
}

export function cartTotals(lines: ResolvedLine[]) {
    return {
        count: lines.reduce((sum, l) => sum + l.quantity, 0),
        total: roundMoney(lines.reduce((sum, l) => sum + l.subtotal, 0)),
    };
}

/** Largest quantity allowed for a unit, considering base units already reserved by other units of the same variant. */
export function maxQuantity(lines: CartLine[], products: Product[], variantId: number, unit: SaleUnit) {
    const hit = findVariant(products, variantId);
    if (!hit) return 0;
    const used = lines
        .filter((l) => l.variantId === variantId && l.unit !== unit)
        .reduce((sum, l) => sum + unitFactor(hit.product, l.unit) * l.quantity, 0);
    return Math.max(0, Math.floor((hit.variant.stock - used) / unitFactor(hit.product, unit)));
}

export function setLineQuantity(lines: CartLine[], variantId: number, unit: SaleUnit, quantity: number) {
    const index = lines.findIndex((l) => l.variantId === variantId && l.unit === unit);
    if (quantity <= 0) return index === -1 ? lines : lines.filter((_, i) => i !== index);
    if (index === -1) return [...lines, { variantId, unit, quantity }];
    return lines.map((l, i) => (i === index ? { ...l, quantity } : l));
}

export function switchLineUnit(
    lines: CartLine[],
    products: Product[],
    variantId: number,
    from: SaleUnit,
    to: SaleUnit,
) {
    const line = lines.find((l) => l.variantId === variantId && l.unit === from);
    if (!line || from === to) return lines;
    const without = lines.filter((l) => l !== line);
    const max = maxQuantity(without, products, variantId, to);
    if (max < 1) return lines;
    const existing = without.find((l) => l.variantId === variantId && l.unit === to)?.quantity ?? 0;
    return setLineQuantity(without, variantId, to, Math.min(max, existing + line.quantity));
}
