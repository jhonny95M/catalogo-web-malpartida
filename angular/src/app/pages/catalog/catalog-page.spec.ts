import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { makeProducts } from '../../../testing/fixtures'
import { CartService } from '../../core/cart.service'
import CatalogPage from './catalog-page'

async function render() {
  TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] })
  const fixture = TestBed.createComponent(CatalogPage)
  fixture.detectChanges()
  TestBed.inject(HttpTestingController).expectOne('/api/products').flush(makeProducts())
  await fixture.whenStable()
  fixture.detectChanges()
  return { fixture, el: fixture.nativeElement as HTMLElement }
}

const cardNames = (el: HTMLElement) => [...el.querySelectorAll('article h3')].map((h) => h.textContent?.trim())

describe('CatalogPage', () => {
  it('loads products from the API and lists those with variants', async () => {
    const { el } = await render()
    expect(cardNames(el)).toEqual(['Hilo de coser 100 m', 'Ron Cartavio', 'Cuaderno A4'])
  })

  it('filters by the search box', async () => {
    const { fixture, el } = await render()
    const search = el.querySelector('input[type="search"]') as HTMLInputElement
    search.value = 'ron'
    search.dispatchEvent(new Event('input'))
    fixture.detectChanges()

    expect(cardNames(el)).toEqual(['Ron Cartavio'])
  })

  it('adds a unit to the shared cart and updates the WhatsApp order bar', async () => {
    const { fixture, el } = await render()
    const ron = [...el.querySelectorAll('article')].find((a) => a.textContent?.includes('Ron Cartavio'))!
    ;[...ron.querySelectorAll('button')].find((b) => b.textContent?.includes('Agregar al pedido'))!.click()
    fixture.detectChanges()

    expect(TestBed.inject(CartService).lines()).toEqual([{ variantId: 21, unit: 'Unidad', quantity: 1 }])
    const bar = el.querySelector('[data-testid="order-bar"]') as HTMLElement
    expect(bar.textContent).toContain('S/ 28.00')
    expect(bar.querySelector('a[href^="https://wa.me/"]')).not.toBeNull()
  })
})
