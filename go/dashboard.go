package main

import (
	"context"
	"net/url"

	"github.com/jackc/pgx/v5"
)

// The dashboard loader, ported from the reference's server/data/dashboard-data.ts.

type dashboardData struct {
	Summary       summary       `json:"summary"`
	PreviousTotal float64       `json:"previousTotal"`
	Discounts     discounts     `json:"discounts"`
	Series        []seriesPoint `json:"series"`
	TopProducts   []topProduct  `json:"topProducts"`
	LowStock      lowStock      `json:"lowStock"`
}

type summary struct {
	Tickets int32   `json:"tickets"`
	Total   float64 `json:"total"`
	Cash    float64 `json:"cash"`
	Yape    float64 `json:"yape"`
}

type discounts struct {
	Total      float64 `json:"total"`
	Routes     int32   `json:"routes"`
	Surcharges float64 `json:"surcharges"`
}

type seriesPoint struct {
	Key   string  `json:"key"`
	Label string  `json:"label"`
	Cash  float64 `json:"cash"`
	Yape  float64 `json:"yape"`
}

type topProduct struct {
	ID       *int32  `json:"id"`
	Name     string  `json:"name"`
	Image    *string `json:"image"`
	Units    int32   `json:"units"`
	Revenue  float64 `json:"revenue"`
	Category string  `json:"category"`
	Share    float64 `json:"share"`
}

type lowStock struct {
	Items []lowStockItem `json:"items"`
	Low   int            `json:"low"`
	Out   int            `json:"out"`
}

type lowStockItem struct {
	Name      string `json:"name"`
	Label     string `json:"label"`
	Stock     int32  `json:"stock"`
	VariantID int32  `json:"variantId"`
	Category  string `json:"category"`
}

const (
	lowStockThreshold = 10

	cashSum = `coalesce(sum(case
		when r.cash_amount is not null then r.cash_amount
		when s.payment_method = 'Efectivo' then s.total
		else 0 end), 0)::float8`

	yapeSum = `coalesce(sum(case
		when r.yape_amount is not null then r.yape_amount
		when s.payment_method <> 'Efectivo' then s.total
		else 0 end), 0)::float8`

	salesInRange = "(s.created_at at time zone 'America/Lima')::date between $1::text::date and $2::text::date"
)

// dashboardRange resolves the range from the query string, with dates in Lima.
func (s *shop) dashboardRange(query url.Values) dateRange {
	return resolveRange(query.Get("range"), query.Get("from"), query.Get("to"), todayInLima(s.now()))
}

// dashboard loads the KPIs, series, top products and low stock for r.
func (s *shop) dashboard(ctx context.Context, r dateRange) (dashboardData, error) {
	previousFrom, previousTo := previousPeriod(r, todayInLima(s.now()))
	conn, err := s.db.Acquire(ctx)
	if err != nil {
		return dashboardData{}, err
	}
	defer conn.Release()
	db := conn.Conn()

	var data dashboardData
	if data.Summary, err = summaryFor(ctx, db, r.From, r.To); err != nil {
		return data, err
	}
	previous, err := summaryFor(ctx, db, previousFrom, previousTo)
	if err != nil {
		return data, err
	}
	data.PreviousTotal = previous.Total
	if data.Discounts, err = discountsFor(ctx, db, r.From, r.To); err != nil {
		return data, err
	}
	if data.Series, err = series(ctx, db, r); err != nil {
		return data, err
	}
	if data.TopProducts, err = topProducts(ctx, db, r.From, r.To); err != nil {
		return data, err
	}
	data.LowStock, err = lowStockItems(ctx, db)
	return data, err
}

func toCategory(value string) string {
	switch value {
	case "Mercería", "Librería", "Licores":
		return value
	default:
		return "Varios"
	}
}

func summaryFor(ctx context.Context, db *pgx.Conn, from, to string) (summary, error) {
	var result summary
	err := db.QueryRow(ctx, `
		select count(*)::int, coalesce(sum(s.total), 0)::float8, `+cashSum+`, `+yapeSum+`
		from sales s
		left join routes r on r.sale_id = s.id
		where `+salesInRange, from, to,
	).Scan(&result.Tickets, &result.Total, &result.Cash, &result.Yape)
	return result, err
}

func discountsFor(ctx context.Context, db *pgx.Conn, from, to string) (discounts, error) {
	var result discounts
	err := db.QueryRow(ctx, `
		select
			coalesce(sum(greatest(r.system_total - r.total, 0)), 0)::float8,
			(count(*) filter (where r.system_total > r.total))::int,
			coalesce(sum(greatest(r.total - r.system_total, 0)), 0)::float8
		from routes r
		where r.status = 'closed'
			and r.system_total is not null
			and (r.closed_at at time zone 'America/Lima')::date between $1::text::date and $2::text::date`, from, to,
	).Scan(&result.Total, &result.Routes, &result.Surcharges)
	return result, err
}

func series(ctx context.Context, db *pgx.Conn, r dateRange) ([]seriesPoint, error) {
	rows, err := db.Query(ctx, `
		select
			to_char(date_trunc($3::text, s.created_at at time zone 'America/Lima'), 'YYYY-MM-DD'),
			`+cashSum+`, `+yapeSum+`
		from sales s
		left join routes r on r.sale_id = s.id
		where `+salesInRange+`
		group by 1`, r.From, r.To, r.Bucket)
	if err != nil {
		return nil, err
	}
	totals := map[string][2]float64{}
	for rows.Next() {
		var key string
		var cash, yape float64
		if err := rows.Scan(&key, &cash, &yape); err != nil {
			rows.Close()
			return nil, err
		}
		totals[key] = [2]float64{cash, yape}
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	points := []seriesPoint{}
	for _, key := range bucketKeys(r) {
		t := totals[key]
		points = append(points, seriesPoint{key, bucketLabel(key, r.Bucket), t[0], t[1]})
	}
	return points, nil
}

func topProducts(ctx context.Context, db *pgx.Conn, from, to string) ([]topProduct, error) {
	rows, err := db.Query(ctx, `
		select
			p.id,
			coalesce(p.name, max(si.product_name)),
			coalesce(p.category, 'Varios'),
			p.image,
			sum(si.base_units)::int as units,
			sum(si.subtotal)::float8 as revenue,
			(sum(sum(si.subtotal)) over ())::float8
		from sale_items si
		join sales s on s.id = si.sale_id
		left join variants v on v.id = si.variant_id
		left join products p on p.id = v.product_id
		where `+salesInRange+`
		group by p.id, p.name, p.category, p.image
		order by revenue desc, units desc
		limit 8`, from, to)
	if err != nil {
		return nil, err
	}
	products := []topProduct{}
	for rows.Next() {
		var p topProduct
		var category string
		var allRevenue float64
		if err := rows.Scan(&p.ID, &p.Name, &category, &p.Image, &p.Units, &p.Revenue, &allRevenue); err != nil {
			rows.Close()
			return nil, err
		}
		p.Category = toCategory(category)
		if allRevenue > 0 {
			p.Share = p.Revenue / allRevenue
		}
		products = append(products, p)
	}
	return products, rows.Err()
}

func lowStockItems(ctx context.Context, db *pgx.Conn) (lowStock, error) {
	rows, err := db.Query(ctx, `
		select v.id, p.name, v.label, v.stock, p.category
		from variants v
		join products p on p.id = v.product_id
		where v.stock <= $1
		order by v.stock asc, p.name asc`, lowStockThreshold)
	if err != nil {
		return lowStock{}, err
	}
	result := lowStock{Items: []lowStockItem{}}
	for rows.Next() {
		var item lowStockItem
		var category string
		if err := rows.Scan(&item.VariantID, &item.Name, &item.Label, &item.Stock, &category); err != nil {
			rows.Close()
			return lowStock{}, err
		}
		item.Category = toCategory(category)
		if item.Stock > 0 {
			result.Low++
		} else {
			result.Out++
		}
		result.Items = append(result.Items, item)
	}
	return result, rows.Err()
}
