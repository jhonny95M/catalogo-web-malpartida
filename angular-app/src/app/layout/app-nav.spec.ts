import { TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { CartService } from '../core/cart.service'
import { AppNav } from './app-nav'

describe('AppNav', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] })
  })

  it('renders the six links in both the desktop and mobile navs', () => {
    const fixture = TestBed.createComponent(AppNav)
    fixture.detectChanges()
    const navs = (fixture.nativeElement as HTMLElement).querySelectorAll('nav[aria-label="Principal"]')

    expect(navs.length).toBe(2)
    for (const nav of navs) {
      const labels = [...nav.querySelectorAll('a')].map((a) => a.textContent?.trim())
      expect(labels).toEqual(['Catálogo', 'Cotizador', 'POS', 'Ruta', 'Inventario', 'Dashboard'])
      for (const icon of nav.querySelectorAll('a svg')) expect(icon.children.length).toBeGreaterThan(0)
    }
  })

  it('shows the cart unit count badge only when the cart has items', () => {
    const fixture = TestBed.createComponent(AppNav)
    fixture.detectChanges()
    const el = fixture.nativeElement as HTMLElement
    expect(el.querySelector('[data-testid="cart-count"]')).toBeNull()

    TestBed.inject(CartService).setQuantity(10, 'Unidad', 3)
    fixture.detectChanges()

    const badges = el.querySelectorAll('[data-testid="cart-count"]')
    expect(badges.length).toBe(2)
    expect(badges[0].textContent?.trim()).toBe('3')
  })
})
