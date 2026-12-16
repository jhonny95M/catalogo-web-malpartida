export type ApiFailure = { ok: false; error: string };

const UNREACHABLE = 'No se pudo conectar con el servidor. Inténtalo nuevamente.';

const HEADERS = { Accept: 'application/json', 'Content-Type': 'application/json' };

/**
 * Sends a mutation to the JSON API. Validation failures come back as `400 { ok: false, error }`
 * and are returned as values (like the former Next.js server actions), never thrown.
 */
export async function send<T extends { ok: true }>(
    method: 'POST' | 'PUT',
    url: string,
    body: unknown,
): Promise<T | ApiFailure> {
    try {
        const response = await fetch(url, { method, headers: HEADERS, body: JSON.stringify(body) });
        const data: unknown = await response.json();
        if (response.ok) return data as T;
        const message = (data as { error?: unknown } | null)?.error;
        return { ok: false, error: typeof message === 'string' ? message : UNREACHABLE };
    } catch {
        return { ok: false, error: UNREACHABLE };
    }
}

/** Reads a JSON API resource; throws when the request fails so callers can show their own error state. */
export async function get<T>(url: string): Promise<T> {
    const response = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`GET ${url} failed with ${response.status}`);
    return (await response.json()) as T;
}
