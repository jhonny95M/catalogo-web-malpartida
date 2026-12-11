import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { send } from './api';

function respond(status: number, body: unknown) {
    const fetch = vi.fn(
        async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
    );
    vi.stubGlobal('fetch', fetch);
    return fetch;
}

describe('send', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('returns the success body', async () => {
        const fetch = respond(200, { ok: true, id: 7 });

        expect(await send<{ ok: true; id: number }>('POST', '/api/x', { a: 1 })).toEqual({ ok: true, id: 7 });
        expect(fetch).toHaveBeenCalledWith(
            '/api/x',
            expect.objectContaining({ method: 'POST', body: JSON.stringify({ a: 1 }) }),
        );
    });

    it('maps a 400 validation response to its error message', async () => {
        respond(400, { ok: false, error: 'Producto no válido.' });

        expect(await send('PUT', '/api/x', {})).toEqual({ ok: false, error: 'Producto no válido.' });
    });

    it('returns a generic message when the server is unreachable', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => {
                throw new TypeError('Failed to fetch');
            }),
        );

        expect(await send('POST', '/api/x', {})).toEqual({
            ok: false,
            error: 'No se pudo conectar con el servidor. Inténtalo nuevamente.',
        });
    });
});
