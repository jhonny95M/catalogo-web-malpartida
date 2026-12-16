/** Lowercases and strips accents so "Mercería" matches "merceria". */
export function normalize(text: string) {
    return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}
