package main

import (
	"testing"
)

// Port of rust/tests/api_dashboard.rs.

func dashboardProduct(t *testing.T, code, name, category string, image any) int {
	t.Helper()
	return insert(t, "products", M{"code": code, "name": name, "brand": "Marca", "category": category, "image": image})
}

func dashboardVariant(t *testing.T, product int, label string, stock int) int {
	t.Helper()
	return insert(t, "variants", M{"product_id": product, "label": label, "price": "1", "stock": stock})
}

func sale(t *testing.T, createdAt, paymentMethod, total string) int {
	t.Helper()
	return insert(t, "sales", M{"payment_method": paymentMethod, "total": total, "created_at": mustTime(t, createdAt)})
}

func saleItem(t *testing.T, saleID, variantID int, name string, units int, subtotal string) int {
	t.Helper()
	return insert(t, "sale_items", M{
		"sale_id": saleID, "variant_id": variantID, "product_name": name, "variant_label": "-", "unit": "Unidad",
		"quantity": units, "base_units": units, "unit_price": "1", "subtotal": subtotal,
	})
}

// closedRoute stores a closed route with amounts (total, system_total, cash_amount, yape_amount).
func closedRoute(t *testing.T, saleID any, closedAt string, amounts [4]string) int {
	t.Helper()
	return insert(t, "routes", M{
		"name": "Ruta", "status": "closed", "sale_id": saleID, "total": amounts[0], "system_total": amounts[1],
		"cash_amount": amounts[2], "yape_amount": amounts[3], "closed_at": mustTime(t, closedAt),
	})
}

func point(key, label string, cash, yape float64) M {
	return M{"key": key, "label": label, "cash": cash, "yape": yape}
}

func rangeJSON(key, from, to, bucket string) M {
	return M{"key": key, "from": from, "to": to, "bucket": bucket}
}

func TestAnEmptyShopGetsTheCurrentLimaWeekWithZeroes(t *testing.T) {
	app := newTestApp(t)
	app.travelTo("2026-12-10T15:00:00Z")

	app.get("/api/dashboard").assertOk().assertExactJSON(M{
		"range": rangeJSON("week", "2026-12-07", "2026-12-13", "day"),
		"data": M{
			"summary":       M{"tickets": 0, "total": 0.0, "cash": 0.0, "yape": 0.0},
			"previousTotal": 0.0,
			"discounts":     M{"total": 0.0, "routes": 0, "surcharges": 0.0},
			"series": A{
				point("2026-12-07", "lun 7", 0, 0),
				point("2026-12-08", "mar 8", 0, 0),
				point("2026-12-09", "mié 9", 0, 0),
				point("2026-12-10", "jue 10", 0, 0),
				point("2026-12-11", "vie 11", 0, 0),
				point("2026-12-12", "sáb 12", 0, 0),
				point("2026-12-13", "dom 13", 0, 0),
			},
			"topProducts": A{},
			"lowStock":    M{"items": A{}, "low": 0, "out": 0},
		},
	})
}

func TestRangesAreResolvedLikeTheReference(t *testing.T) {
	app := newTestApp(t)
	app.travelTo("2026-12-10T15:00:00Z")
	currentMonthSoFar := rangeJSON("custom", "2026-12-01", "2026-12-10", "day")

	cases := []struct {
		query    string
		expected M
	}{
		{"", rangeJSON("week", "2026-12-07", "2026-12-13", "day")},
		{"?range=year", rangeJSON("week", "2026-12-07", "2026-12-13", "day")},
		{"?range=month", rangeJSON("month", "2026-12-01", "2026-12-31", "week")},
		{"?range=month&range=custom", rangeJSON("month", "2026-12-01", "2026-12-31", "week")},
		{"?range=custom", currentMonthSoFar},
		{"?range=custom&from=2026-02-30&to=10-12-2026", currentMonthSoFar},
		{"?range=custom&from=0050-01-01&to=", currentMonthSoFar},
		{"?range=custom&from=%202026-12-03", currentMonthSoFar},
		{"?range=cus%74om&from=2026-12-0%33&to=2026-12-05", rangeJSON("custom", "2026-12-03", "2026-12-05", "day")},
		{"?range=custom&from=2026-12-20&to=2026-12-01", rangeJSON("custom", "2026-12-01", "2026-12-20", "day")},
		{"?range=custom&from=2026-01-01&to=2026-02-02", rangeJSON("custom", "2026-01-01", "2026-02-02", "week")},
		{"?range=custom&from=2026-01-01&to=2026-07-01", rangeJSON("custom", "2026-01-01", "2026-07-01", "month")},
		{"?range=custom&from=2020-01-01&to=2026-12-10", rangeJSON("custom", "2025-12-09", "2026-12-10", "month")},
	}
	for _, c := range cases {
		body := app.get("/api/dashboard" + c.query).assertOk().json().(map[string]any)
		assertJSONEqual(t, c.expected, body["range"])
	}
}

func TestBucketsAreLabelledByWeekAndByMonth(t *testing.T) {
	app := newTestApp(t)
	app.travelTo("2026-12-10T15:00:00Z")

	month := app.get("/api/dashboard?range=month").assertOk().json().(map[string]any)
	pairs := []any{}
	for _, p := range month["data"].(map[string]any)["series"].([]any) {
		pairs = append(pairs, []any{p.(map[string]any)["key"], p.(map[string]any)["label"]})
	}
	assertEqual(t, []any{
		[]any{"2026-11-30", "Sem 30 nov."},
		[]any{"2026-12-07", "Sem 7 dic."},
		[]any{"2026-12-14", "Sem 14 dic."},
		[]any{"2026-12-21", "Sem 21 dic."},
		[]any{"2026-12-28", "Sem 28 dic."},
	}, pairs)

	year := app.get("/api/dashboard?range=custom&from=2025-12-09&to=2026-12-10").assertOk().json().(map[string]any)
	labels := []any{}
	for _, p := range year["data"].(map[string]any)["series"].([]any) {
		labels = append(labels, p.(map[string]any)["label"])
	}
	assertEqual(t, []any{
		"dic. 25", "ene. 26", "feb. 26", "mar. 26", "abr. 26", "may. 26", "jun. 26", "jul. 26", "ago. 26",
		"set. 26", "oct. 26", "nov. 26", "dic. 26",
	}, labels)
}

func TestTheWeekAggregatesSalesByLimaDayWithRoutesTopProductsAndLowStock(t *testing.T) {
	app := newTestApp(t)
	// 04:30 UTC on December 8th is 23:30 on Monday December 7th in Lima.
	app.travelTo("2026-12-08T04:30:00Z")
	thread := dashboardProduct(t, "MER-001", "Hilo", "Mercería", "/products/hilo.png")
	red := dashboardVariant(t, thread, "Rojo", 100)
	blue := dashboardVariant(t, thread, "Azul", 10)
	beer := dashboardProduct(t, "BEB-001", "Cerveza", "Bebidas", nil)
	can := dashboardVariant(t, beer, "Lata", 3)
	candle := dashboardProduct(t, "VAR-001", "Velas", "Varios", nil)
	white := dashboardVariant(t, candle, "Blanca", 0)

	lateMonday := sale(t, "2026-12-08T04:30:00Z", "Efectivo", "50")
	saleItem(t, lateMonday, red, "Hilo", 10, "50")
	lateSunday := sale(t, "2026-12-07T04:59:00Z", "Yape/Plin", "20")
	saleItem(t, lateSunday, can, "Cerveza", 4, "20")
	routeSale := sale(t, "2026-12-07T15:00:00Z", "Mixto", "30")
	saleItem(t, routeSale, can, "Cerveza", 2, "34")
	closedRoute(t, routeSale, "2026-12-07T15:00:00Z", [4]string{"30", "34", "10", "20"})
	closedRoute(t, nil, "2026-12-09T15:00:00Z", [4]string{"12", "10", "12", "0"})
	wednesday := sale(t, "2026-12-09T20:00:00Z", "Yape/Plin", "12.5")
	saleItem(t, wednesday, white+1000, "Producto borrado", 5, "12.5")
	nextMonday := sale(t, "2026-12-14T06:00:00Z", "Efectivo", "99")
	saleItem(t, nextMonday, red, "Hilo", 1, "99")

	allRevenue := 50.0 + 34.0 + 12.5
	app.get("/api/dashboard?range=week").assertOk().assertExactJSON(M{
		"range": rangeJSON("week", "2026-12-07", "2026-12-13", "day"),
		"data": M{
			"summary":       M{"tickets": 3, "total": 92.5, "cash": 60.0, "yape": 32.5},
			"previousTotal": 20.0,
			"discounts":     M{"total": 4.0, "routes": 1, "surcharges": 2.0},
			"series": A{
				point("2026-12-07", "lun 7", 60, 20),
				point("2026-12-08", "mar 8", 0, 0),
				point("2026-12-09", "mié 9", 0, 12.5),
				point("2026-12-10", "jue 10", 0, 0),
				point("2026-12-11", "vie 11", 0, 0),
				point("2026-12-12", "sáb 12", 0, 0),
				point("2026-12-13", "dom 13", 0, 0),
			},
			"topProducts": A{
				M{
					"id": thread, "name": "Hilo", "image": "/products/hilo.png", "units": 10, "revenue": 50.0,
					"category": "Mercería", "share": 50.0 / allRevenue,
				},
				M{
					"id": beer, "name": "Cerveza", "image": nil, "units": 2, "revenue": 34.0,
					"category": "Varios", "share": 34.0 / allRevenue,
				},
				M{
					"id": nil, "name": "Producto borrado", "image": nil, "units": 5, "revenue": 12.5,
					"category": "Varios", "share": 12.5 / allRevenue,
				},
			},
			"lowStock": M{
				"items": A{
					M{"name": "Velas", "label": "Blanca", "stock": 0, "variantId": white, "category": "Varios"},
					M{"name": "Cerveza", "label": "Lata", "stock": 3, "variantId": can, "category": "Varios"},
					M{"name": "Hilo", "label": "Azul", "stock": 10, "variantId": blue, "category": "Mercería"},
				},
				"low": 2,
				"out": 1,
			},
		},
	})
}

func TestTheMonthComparesWithTheSameElapsedDaysBeforeIt(t *testing.T) {
	app := newTestApp(t)
	app.travelTo("2026-12-10T15:00:00Z")
	sale(t, "2026-12-01T17:00:00Z", "Efectivo", "10")
	sale(t, "2026-12-15T17:00:00Z", "Yape/Plin", "7.25")
	sale(t, "2026-11-21T17:00:00Z", "Efectivo", "3")
	sale(t, "2026-11-20T17:00:00Z", "Efectivo", "1000")

	data := app.get("/api/dashboard?range=month").assertOk().json().(map[string]any)["data"].(map[string]any)

	assertJSONEqual(t, 3.0, data["previousTotal"])
	assertJSONEqual(t, M{"tickets": 2, "total": 17.25, "cash": 10.0, "yape": 7.25}, data["summary"])
	assertJSONEqual(t, A{
		point("2026-11-30", "Sem 30 nov.", 10, 0),
		point("2026-12-07", "Sem 7 dic.", 0, 0),
		point("2026-12-14", "Sem 14 dic.", 0, 7.25),
		point("2026-12-21", "Sem 21 dic.", 0, 0),
		point("2026-12-28", "Sem 28 dic.", 0, 0),
	}, data["series"])
}
