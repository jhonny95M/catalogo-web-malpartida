import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { TestBed, type ComponentFixture } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { makeProducts } from '../../../testing/fixtures'
import type { ActiveRoute } from '../../core/api-types'
import RoutePage from './route-page'

const activeRoute: ActiveRoute = {
  id: 5,
  name: 'Ruta Belén',
  createdAt: '2026-10-30T13:00:00.000Z',
  items: [
    { id: 1, variantId: 11, productName: 'Hilo de coser 100 m', variantLabel: 'Blanco', unitPrice: 2.5, quantityOut: 10 },
    { id: 2, variantId: 21, productName: 'Ron Cartavio', variantLabel: '750 ml', unitPrice: 28, quantityOut: 4 },
  ],
}

let http: HttpTestingController

async function flushData(fixture: ComponentFixture<RoutePage>, route: ActiveRoute | null) {
  http.expectOne('/api/products').flush(makeProducts())
  http.expectOne('/api/routes/active').flush(route)
  await fixture.whenStable()
  fixture.detectChanges()
}

async function render(route: ActiveRoute | null) {
  TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] })
  http = TestBed.inject(HttpTestingController)
  const fixture = TestBed.createComponent(RoutePage)
  fixture.detectChanges()
  await flushData(fixture, route)
  return { fixture, el: fixture.nativeElement as HTMLElement }
}

async function afterSave(fixture: ComponentFixture<RoutePage>, route: ActiveRoute | null) {
  await new Promise((resolve) => setTimeout(resolve))
  TestBed.tick()
  await flushData(fixture, route)
}

const button = (el: HTMLElement, text: string) =>
  [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(text)) as HTMLButtonElement
const selectedTab = (el: HTMLElement) => el.querySelector('[role="tab"][aria-selected="true"]')?.id

function type(el: HTMLElement, selector: string, value: string) {
  const input = el.querySelector(selector) as HTMLInputElement
  input.value = value
  input.dispatchEvent(new Event('input'))
}

describe('RoutePage', () => {
  it('opens on dispatch without an active route and sends the loaded route out', async () => {
    const { fixture, el } = await render(null)
    expect(selectedTab(el)).toBe('tab-salida')

    button(el, 'Kit Licores').click()
    fixture.detectChanges()
    expect(button(el, 'Confirmar Salida a Ruta').textContent).toContain('3 u.')

    type(el, '[aria-label="Nombre de la ruta"]', 'Ruta Belén')
    fixture.detectChanges()
    button(el, 'Confirmar Salida a Ruta').click()

    const req = http.expectOne('/api/routes')
    expect(req.request.method).toBe('POST')
    expect(req.request.body).toEqual({ name: 'Ruta Belén', lines: [{ variantId: 21, quantity: 3 }] })
    req.flush({ ok: true, data: { routeId: 5 } })
    await afterSave(fixture, activeRoute)

    expect(selectedTab(el)).toBe('tab-cierre')
    expect(el.textContent).toContain('Ruta Belén')
  })

  it('opens on closing when a route is out and blocks a new dispatch', async () => {
    const { fixture, el } = await render(activeRoute)
    expect(selectedTab(el)).toBe('tab-cierre')

    button(el, '1. Salida').click()
    fixture.detectChanges()
    expect(el.textContent).toContain('Ruta Belén está en la calle')
  })

  it('blocks closing while the payment breakdown does not add up', async () => {
    const { fixture, el } = await render(activeRoute)
    type(el, '#cash-amount', '100')
    fixture.detectChanges()

    expect(el.textContent).toContain('No cuadra: faltan S/ 37.00 para llegar a S/ 137.00')
    expect(button(el, 'Guardar Cierre').disabled).toBe(true)
  })

  it('closes the route with returns, real total and payment split', async () => {
    const { fixture, el } = await render(activeRoute)
    type(el, '#ret-1', '4')
    type(el, '#collected-total', '120')
    type(el, '#yape-amount', '20')
    fixture.detectChanges()
    expect(el.textContent).toContain('-S/ 7.00 (Descuento especial)')

    button(el, 'Guardar Cierre').click()
    const req = http.expectOne('/api/routes/close')
    expect(req.request.body).toEqual({
      routeId: 5,
      collectedTotal: 120,
      cashAmount: 100,
      yapeAmount: 20,
      returns: [
        { itemId: 1, returned: 4 },
        { itemId: 2, returned: 0 },
      ],
    })
    req.flush({
      ok: true,
      data: {
        routeId: 5,
        saleId: 9,
        total: 120,
        systemTotal: 127,
        cashAmount: 100,
        yapeAmount: 20,
        unitsSold: 10,
        unitsReturned: 4,
        paymentMethod: 'Mixto',
      },
    })
    await afterSave(fixture, null)

    expect(el.textContent).toContain('Ruta cerrada')
    expect(el.textContent).toContain('Venta #9 registrada')
    expect(el.textContent).toContain('-S/ 7.00')
  })
})
