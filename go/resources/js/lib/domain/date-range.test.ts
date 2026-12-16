import { describe, expect, it } from 'vite-plus/test';
import { addDays, formatRangeLabel, resolveRange, startOfMonth, startOfWeek, todayInLima } from './date-range';

describe('todayInLima', () => {
    it('reads the calendar date in Lima, five hours behind UTC', () => {
        expect(todayInLima(new Date('2026-12-08T04:30:00Z'))).toBe('2026-12-07');
        expect(todayInLima(new Date('2026-12-10T15:00:00Z'))).toBe('2026-12-10');
    });
});

describe('calendar helpers', () => {
    it('moves across months and finds the Monday and the first of the month', () => {
        expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
        expect(startOfWeek('2026-12-10')).toBe('2026-12-07');
        expect(startOfMonth('2026-12-10')).toBe('2026-12-01');
    });
});

describe('resolveRange', () => {
    const today = '2026-12-10';

    it('defaults to the current week by day', () => {
        expect(resolveRange({}, today)).toEqual({ key: 'week', from: '2026-12-07', to: '2026-12-13', bucket: 'day' });
    });

    it('covers the whole month by week', () => {
        expect(resolveRange({ range: 'month' }, today)).toEqual({
            key: 'month',
            from: '2026-12-01',
            to: '2026-12-31',
            bucket: 'week',
        });
    });

    it('swaps, defaults and clamps custom dates', () => {
        expect(resolveRange({ range: 'custom', from: '2026-12-05', to: '2026-12-01' }, today)).toEqual({
            key: 'custom',
            from: '2026-12-01',
            to: '2026-12-05',
            bucket: 'day',
        });
        expect(resolveRange({ range: 'custom', from: 'bad' }, today)).toMatchObject({ from: '2026-12-01', to: today });
        expect(resolveRange({ range: 'custom', from: '2020-01-01', to: today }, today)).toMatchObject({
            from: '2025-12-09',
            bucket: 'month',
        });
    });
});

describe('formatRangeLabel', () => {
    it('formats the range in Peruvian Spanish', () => {
        const label = formatRangeLabel('2026-12-07', '2026-12-13');
        expect(label).toMatch(/7.*13.*dic.*2026/);
    });
});
