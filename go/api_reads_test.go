package main

import (
	"testing"
)

// Port of rust/tests/api_reads.rs.

func TestProductsAreListedWithTheirVariantsInIDOrder(t *testing.T) {
	app := newTestApp(t)
	thread := insert(t, "products", M{
		"code": "MER-001", "name": "Hilo de coser", "brand": "Gütermann", "category": "Mercería", "image": "/products/hilo.png",
		"variant_type": "Color", "discount": 10, "rating": "4.5", "reviews": 12, "delivery": "Hoy", "pack_size": 12, "box_size": 144,
	})
	red := insert(t, "variants", M{"product_id": thread, "label": "Rojo", "swatch": "#ff0000", "price": "2.50", "stock": 40})
	blue := insert(t, "variants", M{"product_id": thread, "label": "Azul", "swatch": nil, "price": "3", "stock": 0})
	candle := insert(t, "products", M{
		"code": "VAR-001", "name": "Velas", "brand": "Luz", "category": "Varios", "image": nil, "variant_type": "Tamaño",
		"discount": nil, "rating": "0", "reviews": 0, "delivery": nil, "pack_size": 1, "box_size": 1,
	})

	app.get("/api/products").assertOk().assertExactJSON(A{
		M{
			"id": thread, "code": "MER-001", "name": "Hilo de coser", "brand": "Gütermann",
			"category": "Mercería", "image": "/products/hilo.png", "variantType": "Color",
			"discount": 10, "rating": 4.5, "reviews": 12, "delivery": "Hoy", "packSize": 12, "boxSize": 144,
			"variants": A{
				M{"id": red, "label": "Rojo", "swatch": "#ff0000", "price": 2.5, "stock": 40},
				M{"id": blue, "label": "Azul", "swatch": nil, "price": 3.0, "stock": 0},
			},
		},
		M{
			"id": candle, "code": "VAR-001", "name": "Velas", "brand": "Luz", "category": "Varios",
			"image": nil, "variantType": "Tamaño", "discount": nil, "rating": 0.0, "reviews": 0,
			"delivery": nil, "packSize": 1, "boxSize": 1, "variants": A{},
		},
	})
}

func TestThereIsNoActiveRouteByDefault(t *testing.T) {
	app := newTestApp(t)

	response := app.get("/api/routes/active").assertOk().assertExactJSON(nil)
	assertEqual(t, "null\n", response.body)
}

func TestTheLatestActiveRouteIsReturnedWithItsItems(t *testing.T) {
	app := newTestApp(t)
	closed := insert(t, "routes", M{"name": "Ruta cerrada", "status": "closed", "created_at": mustTime(t, "2026-12-01T10:00:00Z")})
	active := insert(t, "routes", M{"name": "Ruta Sur", "status": "active", "created_at": mustTime(t, "2026-12-02T15:04:05.123Z")})
	item := insert(t, "route_items", M{
		"route_id": active, "variant_id": 7, "product_name": "Hilo de coser", "variant_label": "Rojo", "unit_price": "2.50", "quantity_out": 24,
	})
	insert(t, "route_items", M{
		"route_id": closed, "variant_id": 7, "product_name": "Hilo de coser", "variant_label": "Rojo", "unit_price": "2.50", "quantity_out": 3,
	})

	app.get("/api/routes/active").assertOk().assertExactJSON(M{
		"id":        active,
		"name":      "Ruta Sur",
		"createdAt": "2026-12-02T15:04:05.123Z",
		"items": A{
			M{"id": item, "variantId": 7, "productName": "Hilo de coser", "variantLabel": "Rojo", "unitPrice": 2.5, "quantityOut": 24},
		},
	})
}

func TestUnknownAPIResourcesReturnAJSONNotFound(t *testing.T) {
	app := newTestApp(t)

	app.get("/api/no-existe").assertNotFound().assertExactJSON(notFoundJSON)
}

func TestWrongMethodsOnAPIPathsReturnTheJSONNotFound(t *testing.T) {
	app := newTestApp(t)

	for _, path := range []string{"/api/sales", "/api/stock-entries", "/api/products/1", "/api/routes", "/api/routes/close"} {
		app.get(path).assertNotFound().assertExactJSON(notFoundJSON)
	}
	app.delete("/api/products/1").assertNotFound().assertExactJSON(notFoundJSON)
	app.patch("/api/products/1").assertNotFound().assertExactJSON(notFoundJSON)
}

func TestWrongMethodsOnReadOnlyAPIPathsReturnTheJSONNotFound(t *testing.T) {
	app := newTestApp(t)

	for _, path := range []string{"/api/dashboard", "/api/routes/active"} {
		app.post(path, M{}).assertNotFound().assertExactJSON(notFoundJSON)
		app.delete(path).assertNotFound().assertExactJSON(notFoundJSON)
	}
}
