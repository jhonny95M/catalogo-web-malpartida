export type RangeKey = 'week' | 'month' | 'custom';
export type Bucket = 'day' | 'week' | 'month';

export type DateRange = {
    key: RangeKey;
    from: string;
    to: string;
    bucket: Bucket;
};

const TIME_ZONE = 'America/Lima';
const MAX_CUSTOM_DAYS = 366;

function parse(date: string) {
    const [y, m, d] = date.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d));
}

function format(date: Date) {
    return date.toISOString().slice(0, 10);
}

function isValidDate(value: string | undefined): value is string {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = parse(value);
    return !Number.isNaN(date.getTime()) && format(date) === value;
}

export function todayInLima(now = new Date()) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(now);
}

export function addDays(date: string, days: number) {
    const d = parse(date);
    d.setUTCDate(d.getUTCDate() + days);
    return format(d);
}

export function daysBetween(from: string, to: string) {
    return Math.round((parse(to).getTime() - parse(from).getTime()) / 86_400_000);
}

export function startOfWeek(date: string) {
    const dayOfWeek = (parse(date).getUTCDay() + 6) % 7;
    return addDays(date, -dayOfWeek);
}

export function startOfMonth(date: string) {
    return `${date.slice(0, 8)}01`;
}

function endOfMonth(date: string) {
    const d = parse(date);
    return format(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)));
}

/** Client copy of the server's range resolution (the server stays authoritative). */
export function resolveRange(params: { range?: string; from?: string; to?: string }, today = todayInLima()): DateRange {
    if (params.range === 'custom') {
        let from = isValidDate(params.from) ? params.from : startOfMonth(today);
        let to = isValidDate(params.to) ? params.to : today;
        if (from > to) [from, to] = [to, from];
        if (daysBetween(from, to) > MAX_CUSTOM_DAYS) from = addDays(to, -MAX_CUSTOM_DAYS);
        const span = daysBetween(from, to);
        const bucket: Bucket = span <= 31 ? 'day' : span <= 180 ? 'week' : 'month';
        return { key: 'custom', from, to, bucket };
    }

    if (params.range === 'month') {
        return { key: 'month', from: startOfMonth(today), to: endOfMonth(today), bucket: 'week' };
    }

    const from = startOfWeek(today);
    return { key: 'week', from, to: addDays(from, 6), bucket: 'day' };
}

export function formatRangeLabel(from: string, to: string) {
    const fmt = new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
    return fmt.formatRange(parse(from), parse(to));
}
