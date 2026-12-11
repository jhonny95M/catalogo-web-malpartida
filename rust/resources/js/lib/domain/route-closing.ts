import { roundMoney } from './cart';
import { formatPrice } from './products';

type ClosingItem = { id: number; quantityOut: number; unitPrice: number };

/** Raw form state of the nightly route closing. `null` inputs mean "use the computed default". */
export type ClosingInputs = {
    returned: Record<number, number>;
    collectedInput: string | null;
    cashInput: string | null;
    yapeInput: string;
};

export function parseMoney(value: string) {
    const n = Number.parseFloat(value.replace(',', '.'));
    return Number.isFinite(n) && n >= 0 ? roundMoney(n) : 0;
}

export function toCents(n: number) {
    return Math.round(n * 100);
}

/** "S/ 0.00", "+S/ 2.50" or "-S/ 7.00". */
export function formatDifference(difference: number) {
    const cents = toCents(difference);
    return cents === 0 ? formatPrice(0) : `${cents > 0 ? '+' : '-'}${formatPrice(Math.abs(difference))}`;
}

/** Sold units, theoretical total and payment reconciliation (same rules as the Next.js closing form). */
export function computeClosing<T extends ClosingItem>(items: T[], inputs: ClosingInputs) {
    const rows = items.map((item) => {
        const back = inputs.returned[item.id] ?? 0;
        const sold = item.quantityOut - back;
        return { ...item, back, sold, subtotal: roundMoney(sold * item.unitPrice) };
    });
    const totalOut = rows.reduce((s, r) => s + r.quantityOut, 0);
    const totalSold = rows.reduce((s, r) => s + r.sold, 0);
    const systemTotal = roundMoney(rows.reduce((s, r) => s + r.subtotal, 0));

    const collected = inputs.collectedInput === null ? systemTotal : parseMoney(inputs.collectedInput);
    const yape = parseMoney(inputs.yapeInput);
    const cash = inputs.cashInput === null ? roundMoney(Math.max(collected - yape, 0)) : parseMoney(inputs.cashInput);

    const difference = roundMoney(collected - systemTotal);
    const paymentGap = roundMoney(collected - (cash + yape));

    return {
        rows,
        totalOut,
        totalSold,
        systemTotal,
        collected,
        cash,
        yape,
        difference,
        paymentGap,
        paymentsMatch: toCents(paymentGap) === 0,
    };
}
