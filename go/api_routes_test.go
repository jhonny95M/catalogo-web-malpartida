package main

import (
	"net/http"
	"testing"
	"time"
)

// Port of rust/tests/api_routes.rs.

type testVariant struct {
	id    int
	label string
}

func routeProduct(t *testing.T, code, name string) int {
	t.Helper()
	return insert(t, "products", M{"code": code, "name": name, "brand": "Marca", "category": "Licores"})
}

func routeVariant(t *testing.T, product int, label, price string, stock int) testVariant {
	t.Helper()
	return testVariant{insert(t, "variants", M{"product_id": product, "label": label, "price": price, "stock": stock}), label}
}

func activeRouteNamed(t *testing.T, name string) int {
	t.Helper()
	return insert(t, "routes", M{"name": name})
}

func routeItem(t *testing.T, route int, v testVariant, name, price string, quantityOut int) int {
	t.Helper()
	return insert(t, "route_items", M{
		"route_id": route, "variant_id": v.id, "product_name": name, "variant_label": v.label,
		"unit_price": price, "quantity_out": quantityOut,
	})
}

func routeItems(t *testing.T, routeID int) [][]any {
	t.Helper()
	return rows(t, `select variant_id, product_name, variant_label, unit_price::text, quantity_out, quantity_returned
		from route_items where route_id = $1 order by id`, routeID)
}

// routeRow is (name, status, sale_id, total, system_total, cash_amount, yape_amount, closed_at, payment_method).
func routeRow(t *testing.T, id int) []any {
	t.Helper()
	return single(t, `select name, status, sale_id, total::text, system_total::text, cash_amount::text, yape_amount::text,
		closed_at, payment_method from routes where id = $1`, id)
}

func dataField(t *testing.T, response *testResponse, name string) int {
	t.Helper()
	return int(response.json().(map[string]any)["data"].(map[string]any)[name].(float64))
}

func column(all [][]any, index int) []any {
	values := []any{}
	for _, row := range all {
		values = append(values, row[index])
	}
	return values
}

// POST /api/routes

func TestARouteIsDispatchedWithMergedLinesAndStockLeavesTheShop(t *testing.T) {
	app := newTestApp(t)
	beer := routeProduct(t, "LIC-001", "Cerveza")
	can := routeVariant(t, beer, "Lata", "4.50", 100)
	rum := routeProduct(t, "LIC-002", "Ron")
	bottle := routeVariant(t, rum, "750 ml", "32", 10)

	response := app.post("/api/routes", M{
		"name": "   Ruta Norte con un nombre muy largo que supera los sesenta caracteres permitidos   ",
		"lines": A{
			M{"variantId": bottle.id, "quantity": 2},
			M{"variantId": can.id, "quantity": 24},
			M{"variantId": bottle.id, "quantity": 1},
		},
	})

	routeID := dataField(t, response, "routeId")
	response.assertOk().assertExactJSON(M{"ok": true, "data": M{"routeId": routeID}})

	route := routeRow(t, routeID)
	assertEqual(t, "Ruta Norte con un nombre muy largo que supera los sesenta ca", route[0])
	assertEqual(t, "active", route[1])
	assertEqual(t, nil, route[2])
	assertEqual(t, nil, route[3])
	assertEqual(t, nil, route[7])

	assertRows(t, [][]any{
		{can.id, "Cerveza", "Lata", "4.50", 24, nil},
		{bottle.id, "Ron", "750 ml", "32", 3, nil},
	}, routeItems(t, routeID))
	assertEqual(t, 76, stockOf(t, can.id))
	assertEqual(t, 7, stockOf(t, bottle.id))
}

func TestARouteWithoutANameIsNamedAfterTheLimaDate(t *testing.T) {
	app := newTestApp(t)
	// 03:00 UTC on January 6th is still January 5th in Lima.
	app.travelTo("2026-01-06T03:00:00Z")
	beer := routeProduct(t, "LIC-001", "Cerveza")
	can := routeVariant(t, beer, "Lata", "4.50", 10)

	response := app.post("/api/routes", M{"name": "   ", "lines": A{M{"variantId": can.id, "quantity": 1}}}).assertOk()

	assertEqual(t, "Ruta 5/1/2026", routeRow(t, dataField(t, response, "routeId"))[0])
}

func TestInvalidDispatchesAreRejectedWithTheReferenceMessages(t *testing.T) {
	app := newTestApp(t)
	beer := routeProduct(t, "LIC-001", "Cerveza")
	can := routeVariant(t, beer, "Lata", "4.50", 100)
	line := func(quantity any) M { return M{"variantId": can.id, "quantity": quantity} }
	tooMany := A{}
	for range 201 {
		tooMany = append(tooMany, line(1))
	}

	cases := []struct {
		body    any
		message string
	}{
		{M{}, "Agrega al menos un producto."},
		{M{"name": "Ruta", "lines": A{}}, "Agrega al menos un producto."},
		{M{"lines": "x"}, "Agrega al menos un producto."},
		{A{1}, "Agrega al menos un producto."},
		{M{"lines": tooMany}, "Demasiados productos en una sola ruta."},
		{M{"lines": A{M{"variantId": 0, "quantity": 1}}}, "Producto no válido."},
		{M{"lines": A{M{"variantId": "1", "quantity": 1}}}, "Producto no válido."},
		{M{"lines": A{5}}, "Producto no válido."},
		{M{"lines": A{line(0)}}, "Las cantidades deben ser enteros positivos."},
		{M{"lines": A{line(5001)}}, "Las cantidades deben ser enteros positivos."},
		{M{"lines": A{line(1.5)}}, "Las cantidades deben ser enteros positivos."},
		{M{"lines": A{M{"variantId": can.id + 1000, "quantity": 1}}}, "Algún producto ya no está disponible."},
		{M{"lines": A{line(60), line(41)}}, "Stock insuficiente: Cerveza (Lata). Disponible: 100 u."},
	}
	for _, c := range cases {
		app.post("/api/routes", c.body).assertBadRequest().assertExactJSON(errorJSON(c.message))
	}

	assertEmpty(t, "routes")
	assertEmpty(t, "route_items")
	assertEqual(t, 100, stockOf(t, can.id))
}

func TestASecondRouteIsRejectedWhileOneIsActive(t *testing.T) {
	app := newTestApp(t)
	beer := routeProduct(t, "LIC-001", "Cerveza")
	can := routeVariant(t, beer, "Lata", "4.50", 100)
	activeRouteNamed(t, "Ruta Sur")

	app.post("/api/routes", M{"lines": A{M{"variantId": can.id, "quantity": 1}}}).
		assertBadRequest().
		assertExactJSON(errorJSON("Ya hay una ruta activa. Ciérrala antes de iniciar otra."))

	assertCount(t, "routes", 1)
	assertEmpty(t, "route_items")
	assertEqual(t, 100, stockOf(t, can.id))
}

func TestADispatchRejectedOnALaterLineLeavesNoTrace(t *testing.T) {
	app := newTestApp(t)
	beer := routeProduct(t, "LIC-001", "Cerveza")
	can := routeVariant(t, beer, "Lata", "4.50", 100)
	rum := routeProduct(t, "LIC-002", "Ron")
	bottle := routeVariant(t, rum, "750 ml", "32", 2)

	app.post("/api/routes", M{"lines": A{M{"variantId": can.id, "quantity": 10}, M{"variantId": bottle.id, "quantity": 3}}}).
		assertBadRequest().
		assertExactJSON(errorJSON("Stock insuficiente: Ron (750 ml). Disponible: 2 u."))

	assertEmpty(t, "routes")
	assertEqual(t, 100, stockOf(t, can.id))
	assertEqual(t, 2, stockOf(t, bottle.id))
}

func TestANullRouteLineIsAnInternalError(t *testing.T) {
	app := newTestApp(t)

	app.post("/api/routes", M{"lines": A{nil}}).
		assertStatus(http.StatusInternalServerError).
		assertExactJSON(errorJSON("Error interno del servidor."))
}

func TestMalformedJSONIsABadRequestOnBothRouteEndpoints(t *testing.T) {
	app := newTestApp(t)

	for _, path := range []string{"/api/routes", "/api/routes/close"} {
		for _, body := range []string{`{"lines": [`, `"text"`, `7`} {
			app.sendRaw(http.MethodPost, path, body).assertBadRequest().assertExactJSON(errorJSON("Solicitud no válida."))
		}
	}
}

// POST /api/routes/close

func TestClosingARouteRecordsTheSaleReturnsAndPaymentSplit(t *testing.T) {
	app := newTestApp(t)
	app.travelTo("2026-12-10T15:00:00Z")
	beer := routeProduct(t, "LIC-001", "Cerveza")
	can := routeVariant(t, beer, "Lata", "4.50", 76)
	rum := routeProduct(t, "LIC-002", "Ron")
	bottle := routeVariant(t, rum, "750 ml", "32", 7)
	route := activeRouteNamed(t, "Ruta Norte")
	cans := routeItem(t, route, can, "Cerveza", "4.50", 24)
	bottles := routeItem(t, route, bottle, "Ron", "32.00", 3)

	response := app.post("/api/routes/close", M{
		"routeId":        route,
		"collectedTotal": 140.004,
		"cashAmount":     100,
		"yapeAmount":     40,
		"returns": A{
			M{"itemId": cans, "returned": 1},
			M{"itemId": bottles, "returned": 1},
			M{"itemId": cans, "returned": 4},
		},
	})

	saleID := dataField(t, response, "saleId")
	response.assertOk().assertExactJSON(M{
		"ok": true,
		"data": M{
			"routeId":       route,
			"saleId":        saleID,
			"total":         140.0,
			"systemTotal":   154.0,
			"cashAmount":    100.0,
			"yapeAmount":    40.0,
			"unitsSold":     22,
			"unitsReturned": 5,
			"paymentMethod": "Mixto",
		},
	})

	closed := routeRow(t, route)
	assertEqual(t, "closed", closed[1])
	assertEqual(t, "Mixto", closed[8])
	assertEqual(t, saleID, closed[2])
	assertEqual(t, []any{"140.00", "154.00", "100.00", "40.00"}, closed[3:7])
	if !closed[7].(time.Time).Equal(mustTime(t, "2026-12-10T15:00:00Z")) {
		t.Fatalf("closed_at is %v", closed[7])
	}

	assertEqual(t, []any{4, 1}, column(routeItems(t, route), 5))
	assertEqual(t, 80, stockOf(t, can.id))
	assertEqual(t, 8, stockOf(t, bottle.id))

	assertEqual(t, []any{"Ruta Norte", nil, "Mixto", "140.00"},
		single(t, "select customer_name, customer_doc, payment_method, total::text from sales where id = $1", saleID))

	assertRows(t, [][]any{
		{can.id, "Cerveza", "Lata", "Unidad", 20, 20, "4.50", "90.00"},
		{bottle.id, "Ron", "750 ml", "Unidad", 2, 2, "32.00", "64.00"},
	}, rows(t, `select variant_id, product_name, variant_label, unit, quantity, base_units, unit_price::text, subtotal::text
		from sale_items where sale_id = $1 order by id`, saleID))
}

func TestThePaymentMethodFollowsThePaymentSplit(t *testing.T) {
	app := newTestApp(t)
	beer := routeProduct(t, "LIC-001", "Cerveza")
	can := routeVariant(t, beer, "Lata", "4.50", 0)

	for _, split := range []struct {
		cash, yape float64
		method     string
	}{{0, 9, "Yape/Plin"}, {9, 0, "Efectivo"}} {
		route := activeRouteNamed(t, "Ruta")
		routeItem(t, route, can, "Cerveza", "4.50", 2)

		app.post("/api/routes/close", M{"routeId": route, "collectedTotal": 9, "cashAmount": split.cash, "yapeAmount": split.yape, "returns": A{}}).
			assertOk().
			assertJSON(M{"ok": true, "data": M{"paymentMethod": split.method, "unitsSold": 2, "unitsReturned": 0}})
		assertEqual(t, split.method, routeRow(t, route)[8])
	}
	assertCount(t, "sales", 2)
	assertEqual(t, 0, stockOf(t, can.id))
}

func TestARouteWithEverythingReturnedClosesWithoutASale(t *testing.T) {
	app := newTestApp(t)
	beer := routeProduct(t, "LIC-001", "Cerveza")
	can := routeVariant(t, beer, "Lata", "4.50", 0)
	route := activeRouteNamed(t, "Ruta Norte")
	cans := routeItem(t, route, can, "Cerveza", "4.50", 6)

	app.post("/api/routes/close", M{
		"routeId": route, "collectedTotal": 0, "cashAmount": 0, "yapeAmount": 0,
		"returns": A{M{"itemId": cans, "returned": 6}},
	}).assertOk().assertExactJSON(M{
		"ok": true,
		"data": M{
			"routeId": route, "saleId": nil, "total": 0.0, "systemTotal": 0.0, "cashAmount": 0.0,
			"yapeAmount": 0.0, "unitsSold": 0, "unitsReturned": 6, "paymentMethod": "Efectivo",
		},
	})

	closed := routeRow(t, route)
	assertEqual(t, "closed", closed[1])
	assertEqual(t, nil, closed[2])
	assertEqual(t, "0.00", closed[4])
	assertEmpty(t, "sales")
	assertEqual(t, 6, stockOf(t, can.id))
}

func TestChargingForARouteWithNothingSoldRollsEverythingBack(t *testing.T) {
	app := newTestApp(t)
	beer := routeProduct(t, "LIC-001", "Cerveza")
	can := routeVariant(t, beer, "Lata", "4.50", 0)
	route := activeRouteNamed(t, "Ruta Norte")
	cans := routeItem(t, route, can, "Cerveza", "4.50", 6)

	app.post("/api/routes/close", M{
		"routeId": route, "collectedTotal": 5, "cashAmount": 5, "yapeAmount": 0,
		"returns": A{M{"itemId": cans, "returned": 6}},
	}).assertBadRequest().assertExactJSON(errorJSON("No hay unidades vendidas: el total cobrado debe ser S/ 0.00."))

	assertEqual(t, "active", routeRow(t, route)[1])
	assertEqual(t, nil, routeItems(t, route)[0][5])
	assertEqual(t, 0, stockOf(t, can.id))
	assertEmpty(t, "sales")
}

func TestReturningMoreThanWasDispatchedRollsEverythingBack(t *testing.T) {
	app := newTestApp(t)
	beer := routeProduct(t, "LIC-001", "Cerveza")
	can := routeVariant(t, beer, "Lata", "4.50", 0)
	rum := routeProduct(t, "LIC-002", "Ron")
	bottle := routeVariant(t, rum, "750 ml", "32", 0)
	route := activeRouteNamed(t, "Ruta Norte")
	cans := routeItem(t, route, can, "Cerveza", "4.50", 6)
	bottles := routeItem(t, route, bottle, "Ron", "32", 3)

	app.post("/api/routes/close", M{
		"routeId": route, "collectedTotal": 0, "cashAmount": 0, "yapeAmount": 0,
		"returns": A{M{"itemId": cans, "returned": 2}, M{"itemId": bottles, "returned": 4}},
	}).assertBadRequest().assertExactJSON(errorJSON("Ron (750 ml): no pueden regresar más de 3 u."))

	closed := routeRow(t, route)
	assertEqual(t, "active", closed[1])
	assertEqual(t, nil, closed[3])
	assertEqual(t, []any{nil, nil}, column(routeItems(t, route), 5))
	assertEqual(t, 0, stockOf(t, can.id))
	assertEqual(t, 0, stockOf(t, bottle.id))
	assertEmpty(t, "sales")
}

func TestAClosedOrMissingRouteCannotBeClosed(t *testing.T) {
	app := newTestApp(t)
	route := insert(t, "routes", M{"name": "Ruta vieja", "status": "closed"})

	for _, routeID := range []int{route, route + 1000} {
		app.post("/api/routes/close", M{"routeId": routeID, "collectedTotal": 0, "cashAmount": 0, "yapeAmount": 0, "returns": A{}}).
			assertBadRequest().
			assertExactJSON(errorJSON("Esta ruta ya fue cerrada o no existe."))
	}
	assertEmpty(t, "sales")
}

func TestInvalidClosingsAreRejectedWithTheReferenceMessages(t *testing.T) {
	app := newTestApp(t)
	beer := routeProduct(t, "LIC-001", "Cerveza")
	can := routeVariant(t, beer, "Lata", "4.50", 0)
	route := activeRouteNamed(t, "Ruta Norte")
	cans := routeItem(t, route, can, "Cerveza", "4.50", 6)
	closing := func(collected, cash, yape, returns any) M {
		return M{"routeId": route, "collectedTotal": collected, "cashAmount": cash, "yapeAmount": yape, "returns": returns}
	}

	const amounts = "Los montos deben ser números válidos de 0 o más."
	const returns = "Las cantidades de retorno deben ser enteros de 0 o más."
	cases := []struct {
		body    any
		message string
	}{
		{M{}, "Ruta no válida."},
		{A{}, "Ruta no válida."},
		{M{"routeId": 0}, "Ruta no válida."},
		{M{"routeId": "1"}, "Ruta no válida."},
		{M{"routeId": 1.5}, "Ruta no válida."},
		{M{"routeId": route}, amounts},
		{closing(-1, 0, 0, A{}), amounts},
		{closing(1_000_001, 1_000_001, 0, A{}), amounts},
		{closing(10, "10", 0, A{}), amounts},
		{closing(10, 5, 4.99, A{}), "Efectivo + Yape debe ser igual al Total Real Cobrado."},
		{closing(10, 10, 0, nil), "Datos de retorno no válidos."},
		{closing(10, 10, 0, M{}), "Datos de retorno no válidos."},
		{closing(10, 10, 0, A{M{"itemId": cans, "returned": -1}}), returns},
		{closing(10, 10, 0, A{M{"itemId": cans, "returned": 1.5}}), returns},
		{closing(10, 10, 0, A{M{"itemId": "x", "returned": 1}}), returns},
		{closing(10, 10, 0, A{5}), returns},
	}
	for _, c := range cases {
		app.post("/api/routes/close", c.body).assertBadRequest().assertExactJSON(errorJSON(c.message))
	}

	assertEqual(t, "active", routeRow(t, route)[1])
	assertEmpty(t, "sales")
}

func TestANullReturnEntryIsAnInternalError(t *testing.T) {
	app := newTestApp(t)
	route := activeRouteNamed(t, "Ruta Norte")

	app.post("/api/routes/close", M{"routeId": route, "collectedTotal": 0, "cashAmount": 0, "yapeAmount": 0, "returns": A{nil}}).
		assertStatus(http.StatusInternalServerError).
		assertExactJSON(errorJSON("Error interno del servidor."))
}
