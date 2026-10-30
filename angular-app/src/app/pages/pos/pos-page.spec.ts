import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { makeProducts } from '../../../testing/fixtures'
import PosPage from './pos-page'

let http: HttpTestingController

async function render() {
  TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] })
  http = TestBed.inject(HttpTestingController)
  const fixture = TestBed.createComponent(PosPage)
  fixture.detectChanges()
  http.expectOne('/api/products').flush(makeProducts())
  await fixture.whenStable()
  fixture.detectChanges()
  return { fixture, el: fixture.nativeElement as HTMLElement }
}

const tiles = (el: HTMLElement) => [...el.querySelectorAll<HTMLButtonElement>('[data-testid="pos-tile"]')]
const tile = (el: HTMLElement, text: string) => tiles(el).find((b) => b.textContent?.includes(text))!
const submitButton = (el: HTMLElement) =>
  [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Registrar Venta')) as HTMLButtonElement

function type(input: HTMLInputElement, value: string) {
  input.value = value
  input.dispatchEvent(new Event('input'))
}

describe('PosPage', () => {
  it('lists one tile per variant and filters by code, name, brand or variant', async () => {
    const { fixture, el } = await render()
    expect(tiles(el).length).toBe(4)
    expect(tile(el, 'Negro').disabled).toBe(true)

    type(el.querySelector('#pos-search') as HTMLInputElement, 'ron-01')
    fixture.detectChanges()
    expect(tiles(el).map((b) => b.textContent?.includes('Ron Cartavio'))).toEqual([true])
  })

  it('adds tapped variants to the active sale and totals them', async () => {
    const { fixture, el } = await render()
    tile(el, 'Ron Cartavio').click()
    tile(el, 'Ron Cartavio').click()
    fixture.detectChanges()

    expect(el.querySelector('[data-testid="pos-total"]')?.textContent?.trim()).toBe('S/ 56.00')
    expect(tile(el, 'Ron Cartavio').textContent).toContain('750 ml · 3 u.')
  })

  it('blocks an invalid DNI/RUC', async () => {
    const { fixture, el } = await render()
    tile(el, 'Ron Cartavio').click()
    type(el.querySelector('#cust-doc') as HTMLInputElement, '123')
    fixture.detectChanges()

    expect(submitButton(el).disabled).toBe(true)
  })

  it('registers the sale, shows the ticket, clears the sale and reloads stock', async () => {
    const { fixture, el } = await render()
    tile(el, 'Ron Cartavio').click()
    ;(el.querySelector('input[value="Yape/Plin"]') as HTMLInputElement).click()
    type(el.querySelector('#cust-doc') as HTMLInputElement, '12345678')
    fixture.detectChanges()
    submitButton(el).click()

    const req = http.expectOne('/api/sales')
    expect(req.request.body).toEqual({
      lines: [{ variantId: 21, unit: 'Unidad', quantity: 1 }],
      paymentMethod: 'Yape/Plin',
      customerName: '',
      customerDoc: '12345678',
    })
    req.flush({
      ok: true,
      ticket: {
        id: 42,
        createdAt: '2026-10-30T15:00:00.000Z',
        customerName: null,
        customerDoc: '12345678',
        paymentMethod: 'Yape/Plin',
        total: 28,
        items: [{ productName: 'Ron Cartavio', variantLabel: '750 ml', unit: 'Unidad', quantity: 1, unitPrice: 28, subtotal: 28 }],
      },
    })
    await new Promise((resolve) => setTimeout(resolve))
    TestBed.tick()

    // Stock is refreshed from the API after a successful sale.
    http.expectOne('/api/products').flush(makeProducts())
    await fixture.whenStable()
    fixture.detectChanges()

    expect(el.textContent).toContain('BOLETA DE VENTA SIMPLE')
    expect(el.textContent).toContain('N° B001-000042')
    expect(el.textContent).toContain('DNI: 12345678')
    expect(el.querySelector('[data-testid="pos-total"]')?.textContent?.trim()).toBe('S/ 0.00')
  })

  it('shows the server validation message when the sale is rejected', async () => {
    const { fixture, el } = await render()
    tile(el, 'Ron Cartavio').click()
    fixture.detectChanges()
    submitButton(el).click()

    http.expectOne('/api/sales').flush(
      { ok: false, error: 'Stock insuficiente: Ron Cartavio (750 ml). Disponible: 0 u.' },
      { status: 400, statusText: 'Bad Request' },
    )
    await fixture.whenStable()
    fixture.detectChanges()

    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Stock insuficiente')
  })
})
