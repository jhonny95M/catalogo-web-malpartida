import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { makeProducts } from '../../../testing/fixtures'
import { CartService } from '../../core/cart.service'
import QuotePage from './quote-page'

async function render(setup?: (cart: CartService) => void) {
  TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] })
  setup?.(TestBed.inject(CartService))
  const fixture = TestBed.createComponent(QuotePage)
  fixture.detectChanges()
  TestBed.inject(HttpTestingController).expectOne('/api/products').flush(makeProducts())
  await fixture.whenStable()
  fixture.detectChanges()
  return { fixture, el: fixture.nativeElement as HTMLElement }
}

describe('QuotePage', () => {
  it('shows the empty state when the cart is empty', async () => {
    const { el } = await render()
    expect(el.textContent).toContain('Tu cotización está vacía')
  })

  it('lists cart lines with totals and a WhatsApp link carrying the order', async () => {
    const { el } = await render((cart) => cart.setQuantity(21, 'Unidad', 2))

    expect(el.textContent).toContain('Ron Cartavio')
    expect(el.querySelector('[data-testid="quote-total"]')?.textContent?.trim()).toBe('S/ 56.00')
    const link = el.querySelector('a[href^="https://wa.me/51965123456"]') as HTMLAnchorElement
    expect(decodeURIComponent(link.href)).toContain('• 2 x Ron Cartavio (Tamaño: 750 ml) · Unidad · S/ 56.00')
  })

  it('removes a line and returns to the empty state', async () => {
    const { fixture, el } = await render((cart) => cart.setQuantity(21, 'Unidad', 2))
    ;(el.querySelector('[aria-label="Quitar Ron Cartavio"]') as HTMLButtonElement).click()
    fixture.detectChanges()

    expect(TestBed.inject(CartService).lines()).toEqual([])
    expect(el.textContent).toContain('Tu cotización está vacía')
  })
})
