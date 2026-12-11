//! The dashboard loader, ported from the reference's `server/data/dashboard-data.ts`.

use laravel::db;
use serde::Serialize;

use crate::support::date_range::{DateRange, bucket_keys, bucket_label, previous_period};

const LOW_STOCK_THRESHOLD: i32 = 10;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DashboardData {
    summary: Summary,
    previous_total: f64,
    discounts: Discounts,
    series: Vec<SeriesPoint>,
    top_products: Vec<TopProduct>,
    low_stock: LowStock,
}

#[derive(Debug, Default, Serialize, db::FromRow)]
pub struct Summary {
    tickets: i32,
    total: f64,
    cash: f64,
    yape: f64,
}

#[derive(Debug, Serialize)]
pub struct Discounts {
    total: f64,
    routes: i32,
    surcharges: f64,
}

#[derive(Debug, db::FromRow)]
struct DiscountRow {
    discounts: f64,
    discounted_routes: i32,
    surcharges: f64,
}

#[derive(Debug, Serialize)]
pub struct SeriesPoint {
    key: String,
    label: String,
    cash: f64,
    yape: f64,
}

#[derive(Debug, db::FromRow)]
struct SeriesRow {
    k: String,
    cash: f64,
    yape: f64,
}

#[derive(Debug, Serialize)]
pub struct TopProduct {
    id: Option<i32>,
    name: String,
    image: Option<String>,
    units: i32,
    revenue: f64,
    category: &'static str,
    share: f64,
}

#[derive(Debug, db::FromRow)]
struct TopRow {
    id: Option<i32>,
    name: String,
    category: String,
    image: Option<String>,
    units: i32,
    revenue: f64,
    all_revenue: f64,
}

#[derive(Debug, Serialize)]
pub struct LowStock {
    items: Vec<LowStockItem>,
    low: usize,
    out: usize,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LowStockItem {
    name: String,
    label: String,
    stock: i32,
    variant_id: i32,
    category: &'static str,
}

#[derive(Debug, db::FromRow)]
struct LowStockRow {
    variant_id: i32,
    name: String,
    label: String,
    stock: i32,
    category: String,
}

/// KPIs, series, top products and low stock for `range`, with dates resolved in Lima.
pub async fn load(range: &DateRange, today: &str) -> laravel::Result<DashboardData> {
    let previous = previous_period(range, today);

    Ok(DashboardData {
        summary: summary(&range.from, &range.to).await?,
        previous_total: summary(&previous.from, &previous.to).await?.total,
        discounts: discounts(&range.from, &range.to).await?,
        series: series(range).await?,
        top_products: top_products(&range.from, &range.to).await?,
        low_stock: low_stock().await?,
    })
}

fn to_category(value: &str) -> &'static str {
    match value {
        "Mercería" => "Mercería",
        "Librería" => "Librería",
        "Licores" => "Licores",
        _ => "Varios",
    }
}

async fn summary(from: &str, to: &str) -> laravel::Result<Summary> {
    let row = db::query!(
        "select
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
        where (s.created_at at time zone 'America/Lima')::date between {from}::date and {to}::date"
    )
    .select_one_as::<Summary>()
    .await?;

    Ok(row.unwrap_or_default())
}

async fn discounts(from: &str, to: &str) -> laravel::Result<Discounts> {
    let row = db::query!(
        "select
            coalesce(sum(greatest(r.system_total - r.total, 0)), 0)::float8 as discounts,
            (count(*) filter (where r.system_total > r.total))::int as discounted_routes,
            coalesce(sum(greatest(r.total - r.system_total, 0)), 0)::float8 as surcharges
        from routes r
        where r.status = 'closed'
            and r.system_total is not null
            and (r.closed_at at time zone 'America/Lima')::date between {from}::date and {to}::date"
    )
    .select_one_as::<DiscountRow>()
    .await?;

    Ok(row.map_or(
        Discounts {
            total: 0.0,
            routes: 0,
            surcharges: 0.0,
        },
        |row| Discounts {
            total: row.discounts,
            routes: row.discounted_routes,
            surcharges: row.surcharges,
        },
    ))
}

async fn series(range: &DateRange) -> laravel::Result<Vec<SeriesPoint>> {
    let (bucket, from, to) = (range.bucket.as_str(), &range.from, &range.to);
    let rows = db::query!(
        "select
            to_char(date_trunc({bucket}::text, s.created_at at time zone 'America/Lima'), 'YYYY-MM-DD') as k,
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
        where (s.created_at at time zone 'America/Lima')::date between {from}::date and {to}::date
        group by 1"
    )
    .select_as::<SeriesRow>()
    .await?;

    Ok(bucket_keys(range)
        .into_iter()
        .map(|key| {
            let row = rows.iter().find(|row| row.k == key);
            SeriesPoint {
                label: bucket_label(&key, range.bucket),
                cash: row.map_or(0.0, |row| row.cash),
                yape: row.map_or(0.0, |row| row.yape),
                key,
            }
        })
        .collect())
}

async fn top_products(from: &str, to: &str) -> laravel::Result<Vec<TopProduct>> {
    let rows = db::query!(
        "select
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
        where (s.created_at at time zone 'America/Lima')::date between {from}::date and {to}::date
        group by p.id, p.name, p.category, p.image
        order by revenue desc, units desc
        limit 8"
    )
    .select_as::<TopRow>()
    .await?;

    Ok(rows
        .into_iter()
        .map(|row| TopProduct {
            id: row.id,
            name: row.name,
            image: row.image,
            units: row.units,
            revenue: row.revenue,
            category: to_category(&row.category),
            share: if row.all_revenue > 0.0 {
                row.revenue / row.all_revenue
            } else {
                0.0
            },
        })
        .collect())
}

async fn low_stock() -> laravel::Result<LowStock> {
    let threshold = LOW_STOCK_THRESHOLD;
    let rows = db::query!(
        "select v.id as variant_id, p.name, v.label, v.stock, p.category
        from variants v
        join products p on p.id = v.product_id
        where v.stock <= {threshold}
        order by v.stock asc, p.name asc"
    )
    .select_as::<LowStockRow>()
    .await?;

    Ok(LowStock {
        low: rows.iter().filter(|row| row.stock > 0).count(),
        out: rows.iter().filter(|row| row.stock <= 0).count(),
        items: rows
            .into_iter()
            .map(|row| LowStockItem {
                name: row.name,
                label: row.label,
                stock: row.stock,
                variant_id: row.variant_id,
                category: to_category(&row.category),
            })
            .collect(),
    })
}
