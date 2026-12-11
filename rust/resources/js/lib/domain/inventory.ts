import {
    CATEGORIES,
    PRODUCT_IMAGES,
    availableUnits,
    formatPrice,
    getStockStatus,
    unitFactor,
    type Category,
    type Product,
    type SaleUnit,
} from './products';
import { normalize } from './search';

export type InventoryStat = {
    key: 'products' | 'units' | 'restock' | 'value';
    label: string;
    value: string;
    alert: boolean;
};

export type InventoryFilters = { query: string; category: Category | 'Todos'; onlyLow: boolean };

/** Stock expressed in whole packs/boxes plus loose units ("2 + 6 u."), or "—" when not sold that way. */
export function equivalent(stock: number, size: number) {
    if (size <= 1) return '—';
    const whole = Math.floor(stock / size);
    const rest = stock % size;
    return rest ? `${whole} + ${rest} u.` : String(whole);
}

export function inventoryStats(products: Product[]): InventoryStat[] {
    const all = products.flatMap((p) => p.variants);
    const low = all.filter((v) => getStockStatus(v.stock) !== 'in').length;
    return [
        { key: 'products', label: 'Productos', value: String(products.length), alert: false },
        {
            key: 'units',
            label: 'Unidades en stock',
            value: all.reduce((s, v) => s + v.stock, 0).toLocaleString('es-PE'),
            alert: false,
        },
        { key: 'restock', label: 'Variantes por reponer', value: String(low), alert: low > 0 },
        {
            key: 'value',
            label: 'Valor del inventario',
            value: formatPrice(all.reduce((s, v) => s + v.stock * v.price, 0)),
            alert: false,
        },
    ];
}

/** Products matching the filters; with `onlyLow`, only their variants to restock are kept. */
export function filterInventory(products: Product[], { query, category, onlyLow }: InventoryFilters) {
    const q = normalize(query.trim());
    return products
        .filter((p) => category === 'Todos' || p.category === category)
        .filter(
            (p) =>
                !q ||
                normalize(`${p.code} ${p.name} ${p.brand} ${p.variants.map((v) => v.label).join(' ')}`).includes(q),
        )
        .map((p) => ({
            ...p,
            variants: onlyLow ? p.variants.filter((v) => getStockStatus(v.stock) !== 'in') : p.variants,
        }))
        .filter((p) => p.variants.length > 0 || (!onlyLow && p.variants.length === 0));
}

// Stock entries

export function defaultEntryVariantId(products: Product[], requested?: number) {
    return requested ?? products.flatMap((p) => p.variants)[0]?.id;
}

export function findEntryVariant(products: Product[], variantId: number | undefined) {
    for (const product of products) {
        const variant = product.variants.find((v) => v.id === variantId);
        if (variant) return { product, variant };
    }
    return undefined;
}

export function entryUnits(product: Product | undefined): SaleUnit[] {
    return product ? availableUnits(product) : ['Unidad'];
}

/** The chosen unit when the product is sold that way, otherwise loose units. */
export function entryUnit(product: Product | undefined, unit: SaleUnit): SaleUnit {
    return entryUnits(product).includes(unit) ? unit : 'Unidad';
}

export function entryQuantity(quantity: string) {
    return Number.parseInt(quantity, 10);
}

export function entryBaseUnits(product: Product | undefined, unit: SaleUnit, quantity: string) {
    const qty = entryQuantity(quantity);
    return product && qty > 0 ? unitFactor(product, unit) * qty : 0;
}

// Product form

export type VariantDraft = {
    key: string;
    id?: number;
    label: string;
    swatch: string;
    useSwatch: boolean;
    price: string;
    initialStock: string;
};

export type ProductForm = {
    code: string;
    name: string;
    brand: string;
    category: string;
    variantType: string;
    image: string | null;
    discount: string;
    packSize: string;
    boxSize: string;
    variants: VariantDraft[];
};

export type ProductInput = {
    code: string;
    name: string;
    brand: string;
    category: string;
    variantType: string;
    image: string | null;
    discount: number | null;
    packSize: number;
    boxSize: number;
    variants: { id?: number; label: string; swatch: string | null; price: number; initialStock: number }[];
};

let counter = 0;
const newKey = () => `v${++counter}`;

/** Editable form state for a product, or the defaults for a new one. */
export function productForm(product?: Product): ProductForm {
    return {
        code: product?.code ?? '',
        name: product?.name ?? '',
        brand: product?.brand ?? '',
        category: product?.category ?? CATEGORIES[0],
        variantType: product?.variantType ?? 'Color',
        image: product?.image ?? PRODUCT_IMAGES[0],
        discount: product?.discount ? String(product.discount) : '',
        packSize: String(product?.packSize ?? 12),
        boxSize: String(product?.boxSize ?? 144),
        variants: product
            ? product.variants.map((v) => ({
                  key: newKey(),
                  id: v.id,
                  label: v.label,
                  swatch: v.swatch ?? '#2f6b45',
                  useSwatch: Boolean(v.swatch),
                  price: String(v.price),
                  initialStock: String(v.stock),
              }))
            : [{ key: newKey(), label: '', swatch: '#2f6b45', useSwatch: true, price: '', initialStock: '0' }],
    };
}

/** A blank variant row that reuses the previous price. */
export function newVariantDraft(variants: VariantDraft[], variantType: string): VariantDraft {
    return {
        key: newKey(),
        label: '',
        swatch: '#b4362f',
        useSwatch: variantType === 'Color',
        price: variants.at(-1)?.price ?? '',
        initialStock: '0',
    };
}

/** Body for POST/PUT `/api/products`; existing variants never change stock here. */
export function productInput(form: ProductForm): ProductInput {
    return {
        code: form.code,
        name: form.name,
        brand: form.brand,
        category: form.category,
        variantType: form.variantType,
        image: form.image,
        discount: form.discount ? Number(form.discount) : null,
        packSize: Number(form.packSize),
        boxSize: Number(form.boxSize),
        variants: form.variants.map((v) => ({
            id: v.id,
            label: v.label,
            swatch: v.useSwatch ? v.swatch : null,
            price: Number(v.price),
            initialStock: v.id ? 0 : Number(v.initialStock || 0),
        })),
    };
}
