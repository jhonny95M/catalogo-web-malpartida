import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { TestBed, type ComponentFixture } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { makeProducts } from '../../../testing/fixtures'
import InventoryPage from './inventory-page'

let http: HttpTestingController

async function render() {
  TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] })
  http = TestBed.inject(HttpTestingController)
  const fixture = TestBed.createComponent(InventoryPage)
  fixture.detectChanges()
  http.expectOne('/api/products').flush(makeProducts())
  await fixture.whenStable()
  fixture.detectChanges()
  return { fixture, el: fixture.nativeElement as HTMLElement }
}

const rows = (el: HTMLElement) => el.querySelectorAll('tbody tr[data-testid="variant-row"]')
const byLabel = <T extends HTMLElement>(el: HTMLElement, label: string) => el.querySelector(`[aria-label="${label}"]`) as T
const button = (el: HTMLElement, text: string) =>
  [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === text) as HTMLButtonElement

function setValue(el: HTMLElement, selector: string, value: string) {
  const input = el.querySelector(selector) as HTMLInputElement | HTMLSelectElement
  input.value = value
  input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input'))
}

async function settleAfterSave(fixture: ComponentFixture<InventoryPage>) {
  await new Promise((resolve) => setTimeout(resolve))
  TestBed.tick()
  http.expectOne('/api/products').flush(makeProducts())
  await fixture.whenStable()
  fixture.detectChanges()
}

describe('InventoryPage', () => {
  it('summarizes products, units, variants to restock and inventory value', async () => {
    const { el } = await render()
    const stats = [...el.querySelectorAll('[data-testid="stat"]')].map((s) =>
      [...s.querySelectorAll('p')].map((p) => p.textContent?.trim()).join(' '),
    )
    expect(stats).toEqual([
      'Productos 4',
      'Unidades en stock 35',
      'Variantes por reponer 3',
      'Valor del inventario S/ 215.00',
    ])
  })

  it('lists one row per variant with pack and box equivalents, filterable', async () => {
    const { fixture, el } = await render()
    expect(rows(el).length).toBe(4)
    expect(rows(el)[0].textContent).toContain('2 + 6 u.')

    ;(el.querySelector('#inv-low') as HTMLInputElement).click()
    fixture.detectChanges()
    expect(rows(el).length).toBe(3)

    ;(el.querySelector('#inv-low') as HTMLInputElement).click()
    setValue(el, '#inv-search', 'coats')
    fixture.detectChanges()
    expect(rows(el).length).toBe(2)
  })

  it('registers a stock entry converting boxes to base units', async () => {
    const { fixture, el } = await render()
    byLabel<HTMLButtonElement>(el, 'Registrar entrada de Ron Cartavio 750 ml').click()
    fixture.detectChanges()
    await fixture.whenStable()

    expect((el.querySelector('#e-variant') as HTMLSelectElement).value).toBe('21')
    ;(el.querySelector('input[name="unit"][value="Caja"]') as HTMLInputElement).click()
    setValue(el, '#e-qty', '2')
    fixture.detectChanges()
    expect(el.querySelector('[data-testid="entry-preview"]')?.textContent?.replace(/\s+/g, ' ')).toContain('+24 u.')
    expect(el.querySelector('[data-testid="entry-preview"]')?.textContent?.replace(/\s+/g, ' ')).toContain('Nuevo 29')

    button(el, 'Registrar entrada').click()
    const req = http.expectOne('/api/stock-entries')
    expect(req.request.method).toBe('POST')
    expect(req.request.body).toEqual({ variantId: 21, unit: 'Caja', quantity: 2, note: '' })
    req.flush({ ok: true })
    await settleAfterSave(fixture)

    expect(el.querySelector('#e-variant')).toBeNull()
  })

  it('creates a product and keeps the form open with the server error when rejected', async () => {
    const { fixture, el } = await render()
    button(el, 'Nuevo producto').click()
    fixture.detectChanges()
    await fixture.whenStable()

    setValue(el, '#p-code', 'mer-010')
    setValue(el, '#p-name', 'Hilo de algodón')
    setValue(el, '#p-brand', 'Sinfín')
    setValue(el, '[aria-label="Nombre de variante"]', 'Verde')
    setValue(el, '[aria-label="Precio por unidad"]', '3.5')
    setValue(el, '[aria-label="Stock inicial en unidades"]', '20')
    fixture.detectChanges()
    expect((el.querySelector('#p-code') as HTMLInputElement).value).toBe('MER-010')

    button(el, 'Registrar producto').click()
    const req = http.expectOne('/api/products')
    expect(req.request.method).toBe('POST')
    expect(req.request.body).toEqual({
      code: 'MER-010',
      name: 'Hilo de algodón',
      brand: 'Sinfín',
      category: 'Mercería',
      variantType: 'Color',
      image: '/products/hilo.png',
      discount: null,
      packSize: 12,
      boxSize: 144,
      variants: [{ id: undefined, label: 'Verde', swatch: '#2f6b45', price: 3.5, initialStock: 20 }],
    })
    req.flush({ ok: false, error: 'El código MER-010 ya existe.' }, { status: 400, statusText: 'Bad Request' })
    await fixture.whenStable()
    fixture.detectChanges()

    expect(el.querySelector('[role="alert"]')?.textContent).toContain('El código MER-010 ya existe.')
    expect(el.querySelector('#p-code')).not.toBeNull()
  })

  it('edits an existing product without touching its stock', async () => {
    const { fixture, el } = await render()
    byLabel<HTMLButtonElement>(el, 'Editar Ron Cartavio').click()
    fixture.detectChanges()
    await fixture.whenStable()

    expect((byLabel<HTMLInputElement>(el, 'Stock inicial en unidades')).disabled).toBe(true)
    setValue(el, '#p-disc', '15')
    fixture.detectChanges()
    button(el, 'Guardar cambios').click()

    const req = http.expectOne('/api/products/2')
    expect(req.request.method).toBe('PUT')
    expect(req.request.body.discount).toBe(15)
    expect(req.request.body.variants).toEqual([{ id: 21, label: '750 ml', swatch: null, price: 28, initialStock: 0 }])
    req.flush({ ok: true })
    await settleAfterSave(fixture)

    expect(el.querySelector('#p-code')).toBeNull()
  })
})
