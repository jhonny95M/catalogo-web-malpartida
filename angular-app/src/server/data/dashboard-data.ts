import { sql } from 'drizzle-orm'
import { db } from '../db'
import { LOW_STOCK_THRESHOLD, type Category } from '../../domain/products'
import { bucketKeys, bucketLabel, previousPeriod, type DateRange } from '../../domain/date-range'

type SummaryRow = { tickets: number; total: number; cash: number; yape: number }
type DiscountRow = { discounts: number; discounted_routes: number; surcharges: number }
type SeriesRow = { k: string; cash: number; yape: number }
type TopRow = {
  id: number | null
  name: string
  category: string
  image: string | null
  units: number
  revenue: number
  all_revenue: number
}
type LowStockRow = { variant_id: number; name: string; label: string; stock: number; category: string }

export type SalesSummary = SummaryRow
export type SeriesPoint = { key: string; label: string; cash: number; yape: number }
export type TopProduct = Omit<TopRow, 'all_revenue' | 'category'> & { category: Category; share: number }
export type LowStockItem = Omit<LowStockRow, 'variant_id' | 'category'> & { variantId: number; category: Category }

export type DashboardData = {
  summary: SalesSummary
  previousTotal: number
  discounts: { total: number; routes: number; surcharges: number }
  series: SeriesPoint[]
  topProducts: TopProduct[]
  lowStock: { items: LowStockItem[]; low: number; out: number }
}

const saleLocalDate = sql`(s.created_at at time zone 'America/Lima')::date`

function toCategory(value: string): Category {
  return value === 'Mercería' || value === 'Librería' || value === 'Licores' ? value : 'Varios'
}

async function getSummary(from: string, to: string): Promise<SummaryRow> {
  const { rows } = await db.execute<SummaryRow>(sql`
    select
      count(*)::int as tickets,
      coalesce(sum(s.total), 0)::float8 as total,
      coalesce(sum(case
        when r.cash_amount is not null then r.cash_amount
        when s.payment_method = 'Efectivo' then s.total
        else 0 end), 0)::float8 as cash,
      coalesce(sum(case
        when r.yape_amount is not null then r.yape_amount
        when s.payment_method <> 'Efectivo' then s.total
        else 0 end), 0)::float8 as yape
    from sales s
    left join routes r on r.sale_id = s.id
    where ${saleLocalDate} between ${from}::date and ${to}::date
  `)
  return rows[0] ?? { tickets: 0, total: 0, cash: 0, yape: 0 }
}

async function getDiscounts(from: string, to: string) {
  const { rows } = await db.execute<DiscountRow>(sql`
    select
      coalesce(sum(greatest(r.system_total - r.total, 0)), 0)::float8 as discounts,
      (count(*) filter (where r.system_total > r.total))::int as discounted_routes,
      coalesce(sum(greatest(r.total - r.system_total, 0)), 0)::float8 as surcharges
    from routes r
    where r.status = 'closed'
      and r.system_total is not null
      and (r.closed_at at time zone 'America/Lima')::date between ${from}::date and ${to}::date
  `)
  const row = rows[0]
  return { total: row?.discounts ?? 0, routes: row?.discounted_routes ?? 0, surcharges: row?.surcharges ?? 0 }
}

async function getSeries(range: DateRange): Promise<SeriesPoint[]> {
  const { rows } = await db.execute<SeriesRow>(sql`
    select
      to_char(date_trunc(${range.bucket}, s.created_at at time zone 'America/Lima'), 'YYYY-MM-DD') as k,
      coalesce(sum(case
        when r.cash_amount is not null then r.cash_amount
        when s.payment_method = 'Efectivo' then s.total
        else 0 end), 0)::float8 as cash,
      coalesce(sum(case
        when r.yape_amount is not null then r.yape_amount
        when s.payment_method <> 'Efectivo' then s.total
        else 0 end), 0)::float8 as yape
    from sales s
    left join routes r on r.sale_id = s.id
    where ${saleLocalDate} between ${range.from}::date and ${range.to}::date
    group by 1
  `)
  const byKey = new Map(rows.map((r) => [r.k, r]))
  return bucketKeys(range).map((key) => ({
    key,
    label: bucketLabel(key, range.bucket),
    cash: byKey.get(key)?.cash ?? 0,
    yape: byKey.get(key)?.yape ?? 0,
  }))
}

async function getTopProducts(from: string, to: string): Promise<TopProduct[]> {
  const { rows } = await db.execute<TopRow>(sql`
    select
      p.id,
      coalesce(p.name, max(si.product_name)) as name,
      coalesce(p.category, 'Varios') as category,
      p.image,
      sum(si.base_units)::int as units,
      sum(si.subtotal)::float8 as revenue,
      (sum(sum(si.subtotal)) over ())::float8 as all_revenue
    from sale_items si
    join sales s on s.id = si.sale_id
    left join variants v on v.id = si.variant_id
    left join products p on p.id = v.product_id
    where ${saleLocalDate} between ${from}::date and ${to}::date
    group by p.id, p.name, p.category, p.image
    order by revenue desc, units desc
    limit 8
  `)
  return rows.map(({ all_revenue, category, ...row }) => ({
    ...row,
    category: toCategory(category),
    share: all_revenue > 0 ? row.revenue / all_revenue : 0,
  }))
}

async function getLowStock() {
  const { rows } = await db.execute<LowStockRow>(sql`
    select v.id as variant_id, p.name, v.label, v.stock, p.category
    from variants v
    join products p on p.id = v.product_id
    where v.stock <= ${LOW_STOCK_THRESHOLD}
    order by v.stock asc, p.name asc
  `)
  return {
    items: rows.map(({ variant_id, category, ...r }) => ({ ...r, variantId: variant_id, category: toCategory(category) })),
    low: rows.filter((r) => r.stock > 0).length,
    out: rows.filter((r) => r.stock <= 0).length,
  }
}

export async function getDashboardData(range: DateRange): Promise<DashboardData> {
  const prev = previousPeriod(range)
  const [summary, previous, discounts, series, topProducts, lowStock] = await Promise.all([
    getSummary(range.from, range.to),
    getSummary(prev.from, prev.to),
    getDiscounts(range.from, range.to),
    getSeries(range),
    getTopProducts(range.from, range.to),
    getLowStock(),
  ])
  return { summary, previousTotal: previous.total, discounts, series, topProducts, lowStock }
}
