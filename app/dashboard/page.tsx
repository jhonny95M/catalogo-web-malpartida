import type { Metadata } from 'next'
import { PageHeader } from '@/components/page-header'
import { DateRangeFilter } from '@/components/dashboard/date-range-filter'
import { KpiCards } from '@/components/dashboard/kpi-cards'
import { SalesChartCard } from '@/components/dashboard/sales-chart-card'
import { LowStockList } from '@/components/dashboard/low-stock-list'
import { TopProductsTable } from '@/components/dashboard/top-products-table'
import { getDashboardData } from '@/lib/dashboard-data'
import { resolveRange } from '@/lib/date-range'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Dashboard de ventas — Inv. Malpartida' }

type SearchParams = Promise<Record<string, string | string[] | undefined>>

function single(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value
}

export default async function DashboardPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams
  const range = resolveRange({ range: single(params.range), from: single(params.from), to: single(params.to) })
  const data = await getDashboardData(range)

  return (
    <>
      <PageHeader
        eyebrow="Administración"
        title="Dashboard de ventas"
        description="Ventas de tienda, POS y rutas en un solo lugar. Montos en soles, hora de Lima."
      />
      <main className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 lg:px-6">
        <DateRangeFilter range={range} />
        <KpiCards data={data} />
        <div className="grid gap-6 xl:grid-cols-3">
          <SalesChartCard className="xl:col-span-2" series={data.series} bucket={range.bucket} total={data.summary.total} />
          <LowStockList lowStock={data.lowStock} />
        </div>
        <TopProductsTable products={data.topProducts} />
      </main>
    </>
  )
}
