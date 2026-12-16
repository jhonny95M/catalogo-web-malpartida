package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"testing"
)

// Port of rust/tests/api_inventory.rs.

const productBodyJSON = `{
	"code": " hil-002 ",
	"name": "  Hilo grueso ",
	"brand": "Coats",
	"category": "Mercería",
	"variantType": "Color",
	"image": "/products/hilo.png",
	"discount": 15,
	"packSize": 12,
	"boxSize": 144,
	"variants": [
		{ "label": " Negro ", "swatch": "#000000", "price": 2.555, "initialStock": 30 },
		{ "label": "Blanco", "swatch": "white", "price": 3, "initialStock": 0 }
	]
}`

func productBody(t *testing.T) M {
	t.Helper()
	return parseJSON(t, productBodyJSON).(M)
}

func parseJSON(t *testing.T, raw string) any {
	t.Helper()
	var value any
	if err := json.Unmarshal([]byte(raw), &value); err != nil {
		t.Fatal(err)
	}
	return value
}

func inventoryProduct(t *testing.T, code, name string, packSize, boxSize int) int {
	t.Helper()
	return insert(t, "products", M{"code": code, "name": name, "brand": "Marca", "category": "Mercería", "pack_size": packSize, "box_size": boxSize})
}

// variantsOf is (label, swatch, price, stock, id) of the product's variants in id order.
func variantsOf(t *testing.T, productID int) [][]any {
	t.Helper()
	return rows(t, "select label, swatch, price::text, stock, id from variants where product_id = $1 order by id", productID)
}

// entriesOf is (unit, quantity, base_units, note) of the variant's stock entries in id order.
func entriesOf(t *testing.T, variantID int) [][]any {
	t.Helper()
	return rows(t, "select unit, quantity, base_units, note from stock_entries where variant_id = $1 order by id", variantID)
}

func firstFour(all [][]any) [][]any {
	result := [][]any{}
	for _, row := range all {
		result = append(result, row[:4])
	}
	return result
}

func TestAProductIsCreatedWithItsVariantsAndInitialStock(t *testing.T) {
	app := newTestApp(t)

	app.post("/api/products", productBody(t)).assertOk().assertExactJSON(M{"ok": true})

	product := single(t, "select id, name, brand, category, variant_type, image, discount, pack_size, box_size from products where code = 'HIL-002'")
	assertEqual(t, []any{"Hilo grueso", "Coats", "Mercería", "Color", "/products/hilo.png", 15, 12, 144}, product[1:])

	variants := variantsOf(t, product[0].(int))
	assertRows(t, [][]any{{"Negro", "#000000", "2.56", 30}, {"Blanco", nil, "3.00", 0}}, firstFour(variants))

	assertRows(t, [][]any{{"Unidad", 30, 30, "Stock inicial"}}, entriesOf(t, variants[0][4].(int)))
	assertRows(t, [][]any{}, entriesOf(t, variants[1][4].(int)))
}

func TestInvalidImagesAreDroppedAndAMissingDiscountIsNull(t *testing.T) {
	app := newTestApp(t)
	body := productBody(t)
	body["image"] = "https://example.com/x.png"
	body["discount"] = nil

	app.post("/api/products", body).assertOk()

	assertHas(t, "products", M{"code": "HIL-002", "image": nil, "discount": nil})
}

func TestADuplicateProductCodeIsRejected(t *testing.T) {
	app := newTestApp(t)
	inventoryProduct(t, "HIL-002", "Hilo", 1, 1)

	app.post("/api/products", productBody(t)).assertBadRequest().assertExactJSON(errorJSON("El código HIL-002 ya existe."))
	assertCount(t, "products", 1)
	assertEmpty(t, "variants")
}

func TestInvalidProductsAreRejectedWithTheReferenceMessages(t *testing.T) {
	app := newTestApp(t)
	with := func(field string, value any) M {
		body := productBody(t)
		body[field] = value
		return body
	}
	withVariant := func(field string, value any) M {
		body := productBody(t)
		body["variants"].(A)[0].(M)[field] = value
		return body
	}
	twentyOne := A{}
	for range 21 {
		twentyOne = append(twentyOne, M{})
	}

	cases := []struct {
		body    any
		message string
	}{
		{M{}, "El código solo admite letras, números y guiones."},
		{with("code", "A"), "El código solo admite letras, números y guiones."},
		{with("code", "AB CD"), "El código solo admite letras, números y guiones."},
		{with("name", " x "), "Ingresa el nombre del producto."},
		{with("brand", "  "), "Ingresa la marca."},
		{with("category", "Ferretería"), "Categoría no válida."},
		{with("variantType", "Peso"), "Tipo de atributo no válido."},
		{with("discount", 0), "El descuento debe estar entre 1% y 90%."},
		{with("discount", 91), "El descuento debe estar entre 1% y 90%."},
		{with("packSize", 0), "Las equivalencias de paquete y caja deben ser números enteros positivos."},
		{with("boxSize", 1.5), "Las equivalencias de paquete y caja deben ser números enteros positivos."},
		{with("boxSize", 6), "La caja debe contener al menos un paquete."},
		{with("variants", A{}), "Agrega entre 1 y 20 variantes."},
		{with("variants", twentyOne), "Agrega entre 1 y 20 variantes."},
		{withVariant("label", "  "), "Cada variante necesita un nombre (ej. color o medida)."},
		{withVariant("price", 0), `Precio no válido para "Negro".`},
		{withVariant("price", "2.50"), `Precio no válido para "Negro".`},
		{withVariant("price", 100001), `Precio no válido para "Negro".`},
		{withVariant("initialStock", -1), `Stock inicial no válido para "Negro".`},
		{withVariant("id", 0), "Variante no válida."},
		{withVariant("id", nil), "Variante no válida."},
		{with("variants", A{nil}), "No se pudo registrar el producto."},
	}
	for _, c := range cases {
		app.post("/api/products", c.body).assertBadRequest().assertExactJSON(errorJSON(c.message))
	}

	assertEmpty(t, "products")
}

func TestAProductIsUpdatedAndNewVariantsAreAdded(t *testing.T) {
	app := newTestApp(t)
	thread := inventoryProduct(t, "HIL-001", "Hilo", 1, 1)
	red := salesVariant(t, thread, "Rojo", "2.50", 40)
	other := inventoryProduct(t, "VAR-001", "Velas", 1, 1)
	foreign := salesVariant(t, other, "Blanca", "1.20", 5)

	body := productBody(t)
	body["variants"] = parseJSON(t, fmt.Sprintf(`[
		{ "id": %d, "label": "Rojo intenso", "swatch": "#AA0000", "price": 2.8, "initialStock": 999 },
		{ "id": %d, "label": "Robada", "swatch": null, "price": 9, "initialStock": 0 },
		{ "label": "Verde", "swatch": null, "price": 2.5, "initialStock": 12 }
	]`, red, foreign))

	app.put(fmt.Sprintf("/api/products/%d", thread), body).assertOk().assertExactJSON(M{"ok": true})

	updated := single(t, "select code, name, discount, pack_size, box_size from products where id = $1", thread)
	assertEqual(t, []any{"HIL-002", "Hilo grueso", 15, 12, 144}, updated)

	variants := variantsOf(t, thread)
	assertRows(t, [][]any{{"Rojo intenso", "#AA0000", "2.80", 40}, {"Verde", nil, "2.50", 12}}, firstFour(variants))
	assertRows(t, [][]any{}, entriesOf(t, red))
	assertEqual(t, 1, len(entriesOf(t, variants[1][4].(int))))

	assertEqual(t, []any{"Blanca", "1.20"}, single(t, "select label, price::text from variants where id = $1", foreign))
}

func TestUpdatingAProductReportsTheReferenceErrors(t *testing.T) {
	app := newTestApp(t)
	thread := inventoryProduct(t, "HIL-001", "Hilo", 1, 1)
	inventoryProduct(t, "HIL-002", "Otro hilo", 1, 1)

	app.put(fmt.Sprintf("/api/products/%d", thread), productBody(t)).
		assertBadRequest().
		assertExactJSON(errorJSON("El código HIL-002 ya pertenece a otro producto."))

	body := productBody(t)
	body["code"] = "NEW-001"
	app.put(fmt.Sprintf("/api/products/%d", thread+1000), body).
		assertBadRequest().
		assertExactJSON(errorJSON("El producto ya no existe."))

	for _, id := range []string{"abc", "0", "1.5"} {
		app.put("/api/products/"+id, body).assertBadRequest().assertExactJSON(errorJSON("Producto no válido."))
	}

	assertHas(t, "products", M{"id": thread, "code": "HIL-001", "name": "Hilo"})
}

func TestStockEntriesAddBaseUnitsBySaleUnit(t *testing.T) {
	app := newTestApp(t)
	thread := inventoryProduct(t, "HIL-001", "Hilo", 12, 144)
	red := salesVariant(t, thread, "Rojo", "2.50", 10)

	for _, entry := range []struct {
		unit     string
		quantity int
		note     any
	}{{"Caja", 2, "  Proveedor Lima  "}, {"Paquete", 3, ""}, {"Unidad", 4, nil}} {
		app.post("/api/stock-entries", M{"variantId": red, "unit": entry.unit, "quantity": entry.quantity, "note": entry.note}).
			assertOk().
			assertExactJSON(M{"ok": true})
	}

	assertEqual(t, 10+288+36+4, stockOf(t, red))
	assertRows(t, [][]any{{"Caja", 2, 288, "Proveedor Lima"}, {"Paquete", 3, 36, nil}, {"Unidad", 4, 4, nil}}, entriesOf(t, red))
}

func TestInvalidStockEntriesAreRejectedWithTheReferenceMessages(t *testing.T) {
	app := newTestApp(t)
	candle := inventoryProduct(t, "VAR-001", "Velas", 1, 1)
	white := salesVariant(t, candle, "Blanca", "1.20", 5)

	cases := []struct {
		body    any
		message string
	}{
		{M{}, "Selecciona un producto."},
		{M{"variantId": "1", "unit": "Unidad", "quantity": 1}, "Selecciona un producto."},
		{M{"variantId": white, "unit": "Docena", "quantity": 1}, "Unidad no válida."},
		{M{"variantId": white, "unit": "Unidad", "quantity": 0}, "La cantidad debe ser un entero mayor a 0."},
		{M{"variantId": white, "unit": "Unidad", "quantity": 100001}, "La cantidad debe ser un entero mayor a 0."},
		{M{"variantId": white + 1000, "unit": "Unidad", "quantity": 1}, "El producto ya no existe."},
		{M{"variantId": white, "unit": "Paquete", "quantity": 1}, "Este producto no maneja paquetes."},
		{M{"variantId": white, "unit": "Caja", "quantity": 1}, "Este producto no maneja cajas."},
	}
	for _, c := range cases {
		app.post("/api/stock-entries", c.body).assertBadRequest().assertExactJSON(errorJSON(c.message))
	}

	assertEmpty(t, "stock_entries")
	assertEqual(t, 5, stockOf(t, white))
}

func TestMalformedJSONIsABadRequestForEveryWrite(t *testing.T) {
	app := newTestApp(t)

	for _, request := range []struct{ method, path string }{
		{http.MethodPost, "/api/products"}, {http.MethodPut, "/api/products/1"}, {http.MethodPost, "/api/stock-entries"},
	} {
		app.sendRaw(request.method, request.path, "{oops").assertBadRequest().assertExactJSON(errorJSON("Solicitud no válida."))
	}
}

func TestAFailureAfterTheProductUpdateRollsTheWholeUpdateBack(t *testing.T) {
	app := newTestApp(t)
	thread := inventoryProduct(t, "HIL-001", "Hilo", 1, 1)
	body := productBody(t)
	body["variants"] = parseJSON(t, `[
		{ "label": "Verde", "swatch": null, "price": 2.5, "initialStock": 12 },
		{ "id": 3000000000, "label": "Fuera de rango", "swatch": null, "price": 1, "initialStock": 0 }
	]`)

	app.put(fmt.Sprintf("/api/products/%d", thread), body).
		assertBadRequest().
		assertExactJSON(errorJSON("No se pudo actualizar el producto."))

	assertHas(t, "products", M{"id": thread, "code": "HIL-001", "name": "Hilo"})
	assertEmpty(t, "variants")
	assertEmpty(t, "stock_entries")
}
