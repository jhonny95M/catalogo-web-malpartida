import type { Category, Product } from './products';
import { normalize } from './search';

export type SortOption = 'recomendados' | 'menor' | 'mayor';

export type CatalogFilters = {
    query: string;
    category: Category | 'Todos';
    onlyInStock: boolean;
    onlyDeals: boolean;
    sort: SortOption;
};

function minPrice(variants: { price: number }[]) {
    return variants.length ? Math.min(...variants.map((v) => v.price)) : 0;
}

/** Catalog search, filters and sorting (same rules as the Next.js catalog). */
export function filterCatalog(products: Product[], filters: CatalogFilters): Product[] {
    const q = normalize(filters.query.trim());
    const list = products.filter(
        (p) =>
            p.variants.length > 0 &&
            (filters.category === 'Todos' || p.category === filters.category) &&
            (!filters.onlyInStock || p.variants.some((v) => v.stock > 0)) &&
            (!filters.onlyDeals || Boolean(p.discount)) &&
            (!q ||
                normalize(`${p.name} ${p.brand} ${p.category} ${p.variants.map((v) => v.label).join(' ')}`).includes(
                    q,
                )),
    );
    if (filters.sort === 'menor') return [...list].sort((a, b) => minPrice(a.variants) - minPrice(b.variants));
    if (filters.sort === 'mayor') return [...list].sort((a, b) => minPrice(b.variants) - minPrice(a.variants));
    return list;
}
