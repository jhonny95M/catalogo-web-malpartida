package main

import (
	"fmt"
	"net/http"
	"testing"
	"time"
)

// Port of rust/tests/api_sales.rs.

func salesProduct(t *testing.T, code, name string, packSize, boxSize int) int {
	t.Helper()
	return insert(t, "products", M{"code": code, "name": name, "brand": "Marca", "category": "Mercería", "pack_size": packSize, "box_size": boxSize})
}

func salesVariant(t *testing.T, product int, label, price string, stock int) int {
	t.Helper()
	return insert(t, "variants", M{"product_id": product, "label": label, "price": price, "stock": stock})
}

func TestASaleIsRegisteredWithItsItemsAndStockIsDecremented(t *testing.T) {
	app := newTestApp(t)
	thread := salesProduct(t, "MER-001", "Hilo de coser", 12, 144)
	red := salesVariant(t, thread, "Rojo", "2.50", 500)
	pencil := salesProduct(t, "LIB-001", "Lápiz", 1, 1)
	graphite := salesVariant(t, pencil, "HB", "0.80", 10)

	response := app.post("/api/sales", M{
		"lines": A{
			M{"variantId": red, "unit": "Unidad", "quantity": 2},
			M{"variantId": red, "unit": "Paquete", "quantity": 1},
			M{"variantId": graphite, "unit": "Unidad", "quantity": 3},
			M{"variantId": red, "unit": "Caja", "quantity": 2},
			M{"variantId": red, "unit": "Unidad", "quantity": 1},
		},
		"paymentMethod": "Yape/Plin",
		"customerName":  "  Ana Torres  ",
		"customerDoc":   " 12345678 ",
	})

	saleID := int(response.json().(map[string]any)["ticket"].(map[string]any)["id"].(float64))
	sale := single(t, "select id, created_at, customer_name, customer_doc, payment_method, total::text from sales where id = $1", saleID)

	response.assertOk().assertExactJSON(M{
		"ok": true,
		"ticket": M{
			"id":            sale[0],
			"createdAt":     isoTimestamp(sale[1].(time.Time)),
			"customerName":  "Ana Torres",
			"customerDoc":   "12345678",
			"paymentMethod": "Yape/Plin",
			"total":         759.9,
			"items": A{
				M{"productName": "Hilo de coser", "variantLabel": "Rojo", "unit": "Unidad", "quantity": 3, "unitPrice": 2.5, "subtotal": 7.5},
				M{"productName": "Hilo de coser", "variantLabel": "Rojo", "unit": "Paquete x12", "quantity": 1, "unitPrice": 30.0, "subtotal": 30.0},
				M{"productName": "Lápiz", "variantLabel": "HB", "unit": "Unidad", "quantity": 3, "unitPrice": 0.8, "subtotal": 2.4},
				M{"productName": "Hilo de coser", "variantLabel": "Rojo", "unit": "Caja x144", "quantity": 2, "unitPrice": 360.0, "subtotal": 720.0},
			},
		},
	})
	assertEqual(t, []any{"Ana Torres", "12345678", "Yape/Plin", "759.90"}, sale[2:])

	assertRows(t, [][]any{
		{red, "Hilo de coser", "Rojo", "Unidad", 3, 3, "2.50", "7.50"},
		{red, "Hilo de coser", "Rojo", "Paquete x12", 1, 12, "30.00", "30.00"},
		{graphite, "Lápiz", "HB", "Unidad", 3, 3, "0.80", "2.40"},
		{red, "Hilo de coser", "Rojo", "Caja x144", 2, 288, "360.00", "720.00"},
	}, rows(t, `select variant_id, product_name, variant_label, unit, quantity, base_units, unit_price::text, subtotal::text
		from sale_items where sale_id = $1 order by id`, saleID))

	assertEqual(t, 500-3-12-288, stockOf(t, red))
	assertEqual(t, 7, stockOf(t, graphite))
}

func TestAnAnonymousCashSaleStoresNullCustomerFields(t *testing.T) {
	app := newTestApp(t)
	candle := salesProduct(t, "VAR-001", "Velas", 1, 1)
	white := salesVariant(t, candle, "Blanca", "1.20", 5)

	app.post("/api/sales", M{
		"lines":         A{M{"variantId": white, "unit": "Unidad", "quantity": 5}},
		"paymentMethod": "Efectivo",
		"customerName":  "   ",
		"customerDoc":   "",
	}).assertOk().assertJSON(M{
		"ok":     true,
		"ticket": M{"customerName": nil, "customerDoc": nil, "paymentMethod": "Efectivo", "total": 6.0},
	})

	assertHas(t, "sales", M{"customer_name": nil, "customer_doc": nil, "payment_method": "Efectivo"})
	assertEqual(t, 0, stockOf(t, white))
}

func TestASaleWithInsufficientStockIsRejectedAndNothingIsPersisted(t *testing.T) {
	app := newTestApp(t)
	thread := salesProduct(t, "MER-001", "Hilo de coser", 12, 144)
	red := salesVariant(t, thread, "Rojo", "2.50", 100)
	blue := salesVariant(t, thread, "Azul", "2.50", 20)

	app.post("/api/sales", M{
		"lines": A{
			M{"variantId": red, "unit": "Unidad", "quantity": 5},
			M{"variantId": blue, "unit": "Paquete", "quantity": 1},
			M{"variantId": blue, "unit": "Unidad", "quantity": 9},
		},
		"paymentMethod": "Efectivo",
	}).assertBadRequest().assertExactJSON(errorJSON("Stock insuficiente: Hilo de coser (Azul). Disponible: 20 u."))

	assertEmpty(t, "sales")
	assertEmpty(t, "sale_items")
	assertEqual(t, 100, stockOf(t, red))
	assertEqual(t, 20, stockOf(t, blue))
}

func TestInvalidSalesAreRejectedWithTheReferenceMessages(t *testing.T) {
	app := newTestApp(t)
	thread := salesProduct(t, "MER-001", "Hilo de coser", 12, 1)
	red := salesVariant(t, thread, "Rojo", "2.50", 100)
	pencil := salesProduct(t, "LIB-001", "Lápiz", 1, 24)
	graphite := salesVariant(t, pencil, "HB", "0.80", 100)
	line := func(unit string, quantity any) M { return M{"variantId": red, "unit": unit, "quantity": quantity} }
	tooMany := A{}
	for range 61 {
		tooMany = append(tooMany, line("Unidad", 1))
	}

	cases := []struct {
		body    any
		message string
	}{
		{M{}, "Agrega al menos un producto."},
		{M{"lines": A{}, "paymentMethod": "Efectivo"}, "Agrega al menos un producto."},
		{M{"lines": "x", "paymentMethod": "Efectivo"}, "Agrega al menos un producto."},
		{A{1, 2}, "Agrega al menos un producto."},
		{M{"lines": tooMany, "paymentMethod": "Efectivo"}, "Demasiados ítems en una sola venta."},
		{M{"lines": A{line("Unidad", 1)}, "paymentMethod": "Tarjeta"}, "Medio de pago no válido."},
		{M{"lines": A{line("Unidad", 1)}}, "Medio de pago no válido."},
		{M{"lines": A{line("Unidad", 1)}, "paymentMethod": "Efectivo", "customerDoc": "1234567"}, "El DNI debe tener 8 dígitos o el RUC 11 dígitos."},
		{M{"lines": A{line("Unidad", 1)}, "paymentMethod": "Efectivo", "customerDoc": "2060123456A"}, "El DNI debe tener 8 dígitos o el RUC 11 dígitos."},
		{M{"lines": A{M{"variantId": 0, "unit": "Unidad", "quantity": 1}}, "paymentMethod": "Efectivo"}, "Producto no válido."},
		{M{"lines": A{M{"variantId": "1", "unit": "Unidad", "quantity": 1}}, "paymentMethod": "Efectivo"}, "Producto no válido."},
		{M{"lines": A{line("Docena", 1)}, "paymentMethod": "Efectivo"}, "Unidad de venta no válida."},
		{M{"lines": A{line("Unidad", 0)}, "paymentMethod": "Efectivo"}, "Las cantidades deben ser enteros entre 1 y 1000."},
		{M{"lines": A{line("Unidad", 1001)}, "paymentMethod": "Efectivo"}, "Las cantidades deben ser enteros entre 1 y 1000."},
		{M{"lines": A{line("Unidad", 1.5)}, "paymentMethod": "Efectivo"}, "Las cantidades deben ser enteros entre 1 y 1000."},
		{M{"lines": A{M{"variantId": red + graphite + 1000, "unit": "Unidad", "quantity": 1}}, "paymentMethod": "Efectivo"}, "Algún producto ya no está disponible."},
		{M{"lines": A{M{"variantId": graphite, "unit": "Paquete", "quantity": 1}}, "paymentMethod": "Efectivo"}, "Lápiz no se vende por paquete."},
		{M{"lines": A{line("Caja", 1)}, "paymentMethod": "Efectivo"}, "Hilo de coser no se vende por caja."},
	}
	for _, c := range cases {
		app.post("/api/sales", c.body).assertBadRequest().assertExactJSON(errorJSON(c.message))
	}

	assertEmpty(t, "sales")
	assertEqual(t, 100, stockOf(t, red))
	assertEqual(t, 100, stockOf(t, graphite))
}

func TestAWholeNumberWrittenAsADecimalIsAValidQuantity(t *testing.T) {
	app := newTestApp(t)
	candle := salesProduct(t, "VAR-001", "Velas", 1, 1)
	white := salesVariant(t, candle, "Blanca", "1.20", 5)

	app.sendRaw(http.MethodPost, "/api/sales",
		fmt.Sprintf(`{ "lines": [{ "variantId": %d, "unit": "Unidad", "quantity": 2.0 }], "paymentMethod": "Efectivo" }`, white)).
		assertOk().
		assertJSON(M{"ok": true, "ticket": M{"total": 2.4}})
	assertEqual(t, 3, stockOf(t, white))
}

func TestMalformedJSONIsABadRequest(t *testing.T) {
	app := newTestApp(t)

	for _, body := range []string{`{"lines": [`, `"just a string"`, `42`} {
		app.sendRaw(http.MethodPost, "/api/sales", body).assertBadRequest().assertExactJSON(errorJSON("Solicitud no válida."))
	}
}

func TestANullSaleLineIsAnInternalError(t *testing.T) {
	app := newTestApp(t)

	app.post("/api/sales", M{"lines": A{nil}, "paymentMethod": "Efectivo"}).
		assertStatus(http.StatusInternalServerError).
		assertExactJSON(errorJSON("Error interno del servidor."))
}

func TestAVariantIDBeyondTheIntegerColumnFailsLikeADatabaseError(t *testing.T) {
	app := newTestApp(t)

	app.post("/api/sales", M{
		"lines":         A{M{"variantId": int64(3_000_000_000), "unit": "Unidad", "quantity": 1}},
		"paymentMethod": "Efectivo",
	}).assertBadRequest().assertExactJSON(errorJSON("No se pudo registrar la venta. Inténtalo nuevamente."))
	assertEmpty(t, "sales")
}
