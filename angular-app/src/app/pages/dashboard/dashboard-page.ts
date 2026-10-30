import { Component, computed, input } from '@angular/core'
import { httpResource } from '@angular/common/http'
import type { Bucket, DateRange } from '../../../domain/date-range'
import { formatPrice } from '../../../domain/products'
import type { DashboardData } from '../../core/api-types'
import { PageHeader } from '../../shared/page-header'
import { DateRangeFilter } from './date-range-filter'
import { KpiCards } from './kpi-cards'
import { LowStockList } from './low-stock-list'
import { SalesChart } from './sales-chart'
import { TopProductsTable } from './top-products-table'

const CHART_TITLES: Record<Bucket, string> = {
  day: 'Ventas por día',
  week: 'Ventas por semana',
  month: 'Ventas por mes',
}

@Component({
  selector: 'app-dashboard-page',
  imports: [PageHeader, DateRangeFilter, KpiCards, LowStockList, SalesChart, TopProductsTable],
  templateUrl: './dashboard-page.html',
})
export default class DashboardPage {
  // Query params (?range=week|month|custom&from&to), bound by withComponentInputBinding().
  readonly range = input<string>()
  readonly from = input<string>()
  readonly to = input<string>()

  /** The server resolves and validates the range (Lima time zone), exactly like the Next.js page. */
  private readonly dashboard = httpResource<{ range: DateRange; data: DashboardData }>(() => {
    const params: Record<string, string> = {}
    for (const [key, value] of [['range', this.range()], ['from', this.from()], ['to', this.to()]] as const) {
      if (value) params[key] = value
    }
    return { url: '/api/dashboard', params }
  })

  protected readonly result = computed(() => (this.dashboard.hasValue() ? this.dashboard.value() : undefined))
  protected readonly loadError = computed(() => this.dashboard.error() !== undefined)
  protected readonly formatPrice = formatPrice
  protected readonly chartTitles = CHART_TITLES

  protected readonly best = computed(() => {
    const series = this.result()?.data.series ?? []
    return series.reduce<(typeof series)[number] | null>(
      (top, point) => (point.cash + point.yape > (top ? top.cash + top.yape : 0) ? point : top),
      null,
    )
  })
}
