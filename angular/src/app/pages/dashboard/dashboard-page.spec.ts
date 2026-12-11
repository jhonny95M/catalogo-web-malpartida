import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { Router, provideRouter } from '@angular/router'
import type { DashboardData } from '../../core/api-types'
import DashboardPage from './dashboard-page'

const range = { key: 'week', from: '2026-10-26', to: '2026-11-01', bucket: 'day' }

function makeData(overrides: Partial<DashboardData> = {}): DashboardData {
  return {
    summary: { tickets: 4, total: 200, cash: 150, yape: 50 },
    previousTotal: 160,
    discounts: { total: 7, routes: 1, surcharges: 0 },
    series: [
      { key: '2026-10-26', label: 'lun. 26', cash: 100, yape: 20 },
      { key: '2026-10-27', label: 'mar. 27', cash: 50, yape: 30 },
    ],
    topProducts: [
      { id: 2, name: 'Ron Cartavio', category: 'Licores', image: '/products/ron.png', units: 5, revenue: 140, share: 0.7 },
      { id: 1, name: 'Hilo de coser 100 m', category: 'Mercería', image: null, units: 24, revenue: 60, share: 0.3 },
    ],
    lowStock: {
      items: [{ variantId: 21, name: 'Ron Cartavio', label: '750 ml', stock: 5, category: 'Licores' }],
      low: 1,
      out: 2,
    },
    ...overrides,
  }
}

let http: HttpTestingController

async function render(inputs: Record<string, string> = {}, data = makeData(), resolvedRange: object = range) {
  TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] })
  http = TestBed.inject(HttpTestingController)
  const fixture = TestBed.createComponent(DashboardPage)
  for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value)
  fixture.detectChanges()
  const req = http.expectOne((r) => r.url === '/api/dashboard')
  req.flush({ range: resolvedRange, data })
  await fixture.whenStable()
  fixture.detectChanges()
  return { fixture, el: fixture.nativeElement as HTMLElement, req }
}

const text = (el: Element | null) => el?.textContent?.replace(/\s+/g, ' ').trim()

describe('DashboardPage', () => {
  it('requests the selected range and renders KPIs', async () => {
    const { el, req } = await render({ range: 'month' })
    expect(req.request.params.get('range')).toBe('month')

    const kpis = [...el.querySelectorAll('[data-testid="kpi"]')].map(text)
    expect(kpis[0]).toContain('S/ 200.00')
    expect(kpis[0]).toContain('25.0%')
    expect(kpis[0]).toContain('75%')
    expect(kpis[1]).toContain('S/ 7.00')
    expect(kpis[1]).toContain('1 ruta cerrada con rebaja')
    expect(kpis[2]).toContain('3 alertas')
    expect(kpis[3]).toContain('S/ 50.00')
    expect(kpis[3]).toContain('4 ventas registradas')
  })

  it('charts one stacked bar per period with the best one highlighted', async () => {
    const { el } = await render()
    expect(text(el.querySelector('#sales-chart-title'))).toBe('Ventas por día')
    expect(el.querySelectorAll('[data-testid="bar"]').length).toBe(2)
    expect(text(el.querySelector('[aria-labelledby="sales-chart-title"]'))).toContain('mejor: lun. 26')
  })

  it('lists top products and low-stock alerts', async () => {
    const { el } = await render()
    const rows = [...el.querySelectorAll('[aria-labelledby="top-products-title"] tbody tr')].map(text)
    expect(rows[0]).toContain('Ron Cartavio')
    expect(rows[0]).toContain('S/ 140.00')
    expect(text(el.querySelector('[aria-labelledby="low-stock-title"]'))).toContain('5 u.')
  })

  it('shows the empty state when there are no sales', async () => {
    const { el } = await render({}, makeData({ topProducts: [] }))
    expect(el.textContent).toContain('Aún no hay ventas en este periodo')
  })

  it('applies a custom date range through the URL', async () => {
    const custom = { key: 'custom', from: '2026-10-01', to: '2026-10-30', bucket: 'day' }
    const { el } = await render({ range: 'custom', from: '2026-10-01', to: '2026-10-30' }, makeData(), custom)
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true)

    const from = el.querySelector('input[name="from"]') as HTMLInputElement
    from.value = '2026-10-05'
    ;(el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit', { cancelable: true }))

    expect(navigate).toHaveBeenCalledWith(['/dashboard'], {
      queryParams: { range: 'custom', from: '2026-10-05', to: '2026-10-30' },
    })
  })
})
