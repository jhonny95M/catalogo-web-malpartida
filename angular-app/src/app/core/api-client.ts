import { HttpClient, HttpErrorResponse } from '@angular/common/http'
import { Service, inject } from '@angular/core'
import { firstValueFrom } from 'rxjs'

export type ApiFailure = { ok: false; error: string }

const UNREACHABLE = 'No se pudo conectar con el servidor. Inténtalo nuevamente.'

/**
 * Sends mutations to the Express API. Validation failures come back as `400 { ok: false, error }`
 * and are returned as values (like the former Next.js server actions), never thrown.
 */
@Service()
export class ApiClient {
  private readonly http = inject(HttpClient)

  async send<T extends { ok: true }>(method: 'POST' | 'PUT', url: string, body: unknown): Promise<T | ApiFailure> {
    try {
      return await firstValueFrom(this.http.request<T>(method, url, { body }))
    } catch (error) {
      const message = error instanceof HttpErrorResponse ? (error.error as { error?: unknown } | null)?.error : undefined
      return { ok: false, error: typeof message === 'string' ? message : UNREACHABLE }
    }
  }
}
