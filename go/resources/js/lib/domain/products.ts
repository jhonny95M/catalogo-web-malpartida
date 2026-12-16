export type Category = 'Mercería' | 'Librería' | 'Licores' | 'Varios';

export type SaleUnit = 'Unidad' | 'Paquete' | 'Caja';

export type Variant = {
    id: number;
    label: string;
    swatch: string | null;
    price: number;
    stock: number;
};

export type Product = {
    id: number;
    code: string;
    name: string;
    brand: string;
    category: Category;
    image: string | null;
    variantType: string;
    variants: Variant[];
    discount: number | null;
    rating: number;
    reviews: number;
    delivery: string | null;
    packSize: number;
    boxSize: number;
};

export type StockStatus = 'in' | 'low' | 'out';

export const CATEGORIES: Category[] = ['Mercería', 'Librería', 'Licores', 'Varios'];

export const SALE_UNITS: SaleUnit[] = ['Unidad', 'Paquete', 'Caja'];

export const VARIANT_TYPES = ['Color', 'Tamaño', 'Medida', 'Tipo', 'Sabor'] as const;

export const PRODUCT_IMAGES = [
    '/products/hilo.png',
    '/products/botones.png',
    '/products/cinta.png',
    '/products/ron.png',
    '/products/vino.png',
    '/products/cerveza.png',
    '/products/cuaderno.png',
    '/products/lapices.png',
    '/products/boligrafos.png',
    '/products/velas.png',
    '/products/pilas.png',
];

export const CATEGORY_IMAGES: Record<Category, string> = {
    Mercería: '/products/hilo.png',
    Librería: '/products/cuaderno.png',
    Licores: '/products/ron.png',
    Varios: '/products/velas.png',
};

export const STORE = {
    name: 'Inv. Malpartida',
    legalName: 'Inversiones Malpartida E.I.R.L.',
    ruc: '20601234567',
    address: 'Calle Brasil con 28 de Julio, San Martín - Pangoa',
};

export const WHATSAPP_NUMBER = '51965123456';

export const LOW_STOCK_THRESHOLD = 10;

export function getStockStatus(stock: number): StockStatus {
    if (stock <= 0) return 'out';
    if (stock <= LOW_STOCK_THRESHOLD) return 'low';
    return 'in';
}

export function getListPrice(price: number, discount?: number | null) {
    if (!discount) return null;
    return Math.round(price / (1 - discount / 100));
}

export function formatPrice(value: number) {
    return `S/ ${value.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function unitFactor(product: Pick<Product, 'packSize' | 'boxSize'>, unit: SaleUnit) {
    if (unit === 'Paquete') return product.packSize;
    if (unit === 'Caja') return product.boxSize;
    return 1;
}

export function unitLabel(product: Pick<Product, 'packSize' | 'boxSize'>, unit: SaleUnit) {
    if (unit === 'Unidad') return 'Unidad';
    return `${unit} x${unitFactor(product, unit)}`;
}

export function availableUnits(product: Pick<Product, 'packSize' | 'boxSize'>): SaleUnit[] {
    return SALE_UNITS.filter((unit) => unit === 'Unidad' || unitFactor(product, unit) > 1);
}
