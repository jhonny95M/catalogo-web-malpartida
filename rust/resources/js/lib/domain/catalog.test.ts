import { describe, expect, it } from 'vite-plus/test';
import { makeProducts } from '../testing/fixtures';
import { filterCatalog, type CatalogFilters } from './catalog';

const base: CatalogFilters = {
    query: '',
    category: 'Todos',
    onlyInStock: false,
    onlyDeals: false,
    sort: 'recomendados',
};
const ids = (filters: Partial<CatalogFilters>) =>
    filterCatalog(makeProducts(), { ...base, ...filters }).map((p) => p.id);

describe('filterCatalog', () => {
    it('hides products without variants and keeps the original order by default', () => {
        expect(ids({})).toEqual([1, 2, 3]);
    });

    it('searches name, brand, category and variant labels ignoring accents and case', () => {
        expect(ids({ query: 'merceria' })).toEqual([1]);
        expect(ids({ query: '  CARTAVIO ' })).toEqual([2]);
        expect(ids({ query: 'cuadriculado' })).toEqual([3]);
        expect(ids({ query: 'inexistente' })).toEqual([]);
    });

    it('filters by category, stock and deals', () => {
        expect(ids({ category: 'Licores' })).toEqual([2]);
        expect(ids({ onlyInStock: true })).toEqual([1, 2]);
        expect(ids({ onlyDeals: true })).toEqual([2]);
    });

    it('sorts by lowest variant price', () => {
        expect(ids({ sort: 'menor' })).toEqual([1, 3, 2]);
        expect(ids({ sort: 'mayor' })).toEqual([2, 3, 1]);
    });
});
