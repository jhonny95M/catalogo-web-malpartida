package main

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
)

type product struct {
	ID          int32     `json:"id"`
	Code        string    `json:"code"`
	Name        string    `json:"name"`
	Brand       string    `json:"brand"`
	Category    string    `json:"category"`
	Image       *string   `json:"image"`
	VariantType string    `json:"variantType"`
	Discount    *int32    `json:"discount"`
	Rating      float64   `json:"rating"`
	Reviews     int32     `json:"reviews"`
	Delivery    *string   `json:"delivery"`
	PackSize    int32     `json:"packSize"`
	BoxSize     int32     `json:"boxSize"`
	Variants    []variant `json:"variants"`
}

type variant struct {
	ID     int32   `json:"id"`
	Label  string  `json:"label"`
	Swatch *string `json:"swatch"`
	Price  float64 `json:"price"`
	Stock  int32   `json:"stock"`
}

type activeRoute struct {
	ID        int32             `json:"id"`
	Name      string            `json:"name"`
	CreatedAt string            `json:"createdAt"`
	Items     []activeRouteItem `json:"items"`
}

type activeRouteItem struct {
	ID           int32   `json:"id"`
	VariantID    int32   `json:"variantId"`
	ProductName  string  `json:"productName"`
	VariantLabel string  `json:"variantLabel"`
	UnitPrice    float64 `json:"unitPrice"`
	QuantityOut  int32   `json:"quantityOut"`
}

// products lists the catalog products with their variants, in id order: the /api/products payload and the pages'
// products prop.
func (s *shop) products(ctx context.Context) ([]product, error) {
	conn, err := s.db.Acquire(ctx)
	if err != nil {
		return nil, err
	}
	defer conn.Release()

	variants := map[int32][]variant{}
	rows, err := conn.Query(ctx, "select id, product_id, label, swatch, price::float8, stock from variants order by id")
	if err != nil {
		return nil, err
	}
	for rows.Next() {
		var v variant
		var productID int32
		if err := rows.Scan(&v.ID, &productID, &v.Label, &v.Swatch, &v.Price, &v.Stock); err != nil {
			rows.Close()
			return nil, err
		}
		variants[productID] = append(variants[productID], v)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	rows, err = conn.Query(ctx, `
		select id, code, name, brand, category, image, variant_type, discount, rating::float8, reviews, delivery,
			pack_size, box_size
		from products order by id`)
	if err != nil {
		return nil, err
	}
	products := []product{}
	for rows.Next() {
		var p product
		if err := rows.Scan(&p.ID, &p.Code, &p.Name, &p.Brand, &p.Category, &p.Image, &p.VariantType, &p.Discount,
			&p.Rating, &p.Reviews, &p.Delivery, &p.PackSize, &p.BoxSize); err != nil {
			rows.Close()
			return nil, err
		}
		p.Variants = variants[p.ID]
		if p.Variants == nil {
			p.Variants = []variant{}
		}
		products = append(products, p)
	}
	return products, rows.Err()
}

// activeRoute is the route currently on the street, shared by /api/routes/active and the /ruta page; nil when
// there is none.
func (s *shop) activeRoute(ctx context.Context) (*activeRoute, error) {
	conn, err := s.db.Acquire(ctx)
	if err != nil {
		return nil, err
	}
	defer conn.Release()

	var route activeRoute
	var createdAt time.Time
	err = conn.QueryRow(ctx,
		"select id, name, created_at from routes where status = 'active' order by created_at desc limit 1",
	).Scan(&route.ID, &route.Name, &createdAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	route.CreatedAt = isoTimestamp(createdAt)

	rows, err := conn.Query(ctx, `
		select id, variant_id, product_name, variant_label, unit_price::float8, quantity_out
		from route_items where route_id = $1 order by id`, route.ID)
	if err != nil {
		return nil, err
	}
	route.Items, err = pgx.CollectRows(rows, func(row pgx.CollectableRow) (activeRouteItem, error) {
		var item activeRouteItem
		err := row.Scan(&item.ID, &item.VariantID, &item.ProductName, &item.VariantLabel, &item.UnitPrice, &item.QuantityOut)
		return item, err
	})
	if err != nil {
		return nil, err
	}
	if route.Items == nil {
		route.Items = []activeRouteItem{}
	}
	return &route, nil
}
