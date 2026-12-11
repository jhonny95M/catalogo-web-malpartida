import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { ApiClient } from './api-client'

describe('ApiClient', () => {
  let api: ApiClient
  let http: HttpTestingController

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] })
    api = TestBed.inject(ApiClient)
    http = TestBed.inject(HttpTestingController)
  })

  it('returns the success body', async () => {
    const result = api.send<{ ok: true; id: number }>('POST', '/api/x', { a: 1 })
    const req = http.expectOne('/api/x')
    expect(req.request.method).toBe('POST')
    expect(req.request.body).toEqual({ a: 1 })
    req.flush({ ok: true, id: 7 })
    expect(await result).toEqual({ ok: true, id: 7 })
  })

  it('maps a 400 validation response to its error message', async () => {
    const result = api.send('PUT', '/api/x', {})
    http.expectOne('/api/x').flush({ ok: false, error: 'Producto no válido.' }, { status: 400, statusText: 'Bad Request' })
    expect(await result).toEqual({ ok: false, error: 'Producto no válido.' })
  })

  it('returns a generic message when the server is unreachable', async () => {
    const result = api.send('POST', '/api/x', {})
    http.expectOne('/api/x').error(new ProgressEvent('error'))
    expect(await result).toEqual({ ok: false, error: 'No se pudo conectar con el servidor. Inténtalo nuevamente.' })
  })
})
