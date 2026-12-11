import { TestBed } from '@angular/core/testing'
import { makeProducts } from '../../../testing/fixtures'
import { ProductCard } from './product-card'

function render(productIndex: number, quantity = 0, max = 99) {
  const fixture = TestBed.createComponent(ProductCard)
  fixture.componentRef.setInput('product', makeProducts()[productIndex])
  fixture.componentRef.setInput('quantityOf', () => quantity)
  fixture.componentRef.setInput('maxOf', () => max)
  const changes: { variantId: number; delta: number }[] = []
  fixture.componentInstance.quantityChange.subscribe((change) => changes.push(change))
  fixture.detectChanges()
  return { el: fixture.nativeElement as HTMLElement, changes }
}

const buttonByText = (el: HTMLElement, text: string) =>
  [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === text) as HTMLButtonElement | undefined

describe('ProductCard', () => {
  it('selects the first variant with stock and adds one unit of it', () => {
    const { el, changes } = render(0)
    expect((el.querySelector('select') as HTMLSelectElement).value).toBe('11')

    buttonByText(el, 'Agregar al pedido')!.click()
    expect(changes).toEqual([{ variantId: 11, delta: 1 }])
  })

  it('marks sold-out variants and disables adding them', () => {
    const { el } = render(2)
    expect(el.textContent).toContain('Agotado')
    expect(buttonByText(el, 'Sin stock')!.disabled).toBe(true)
  })

  it('shows the quantity already in the order with -/+ controls', () => {
    const { el, changes } = render(0, 2, 2)
    expect(el.textContent).toContain('2 en pedido')

    const add = el.querySelector('[aria-label="Agregar una unidad de Hilo de coser 100 m"]') as HTMLButtonElement
    expect(add.disabled).toBe(true)
    ;(el.querySelector('[aria-label="Quitar una unidad de Hilo de coser 100 m"]') as HTMLButtonElement).click()
    expect(changes).toEqual([{ variantId: 11, delta: -1 }])
  })

  it('shows the discount and the list price', () => {
    const { el } = render(1)
    expect(el.textContent).toContain('-10%')
    expect(el.textContent).toContain('S/ 31.00')
    expect(el.textContent).toContain('S/ 28.00')
  })
})
