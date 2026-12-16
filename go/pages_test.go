package main

import (
	"testing"
)

// Ports of rust/tests/pages.rs, pages_pos_inventory.rs and pages_route_dashboard.rs.

const (
	catalogTitle   = "Inversiones Malpartida — Mercería, Librería y Licores en San Martín de Pangoa"
	dashboardTitle = "Dashboard de ventas — Inv. Malpartida"
)

func createThread(t *testing.T) (thread, red int) {
	t.Helper()
	thread = insert(t, "products", M{
		"code": "MER-001", "name": "Hilo de coser", "brand": "Gütermann", "category": "Mercería", "image": "/products/hilo.png",
		"variant_type": "Color", "discount": 10, "rating": "4.5", "reviews": 12, "delivery": "Delivery hoy", "pack_size": 12, "box_size": 144,
	})
	red = insert(t, "variants", M{"product_id": thread, "label": "Rojo", "swatch": "#ff0000", "price": "2.50", "stock": 40})
	return thread, red
}

func createRum(t *testing.T) (rum, bottle int) {
	t.Helper()
	rum = insert(t, "products", M{
		"code": "LIC-001", "name": "Ron Cartavio", "brand": "Cartavio", "category": "Licores", "image": "/products/ron.png",
		"variant_type": "Tamaño", "discount": nil, "rating": "4.2", "reviews": 3, "delivery": nil, "pack_size": 1, "box_size": 12,
	})
	bottle = insert(t, "variants", M{"product_id": rum, "label": "750 ml", "swatch": nil, "price": "28.00", "stock": 5})
	return rum, bottle
}

func rumJSON(rum, bottle int) A {
	return A{M{
		"id": rum, "code": "LIC-001", "name": "Ron Cartavio", "brand": "Cartavio",
		"category": "Licores", "image": "/products/ron.png", "variantType": "Tamaño",
		"discount": nil, "rating": 4.2, "reviews": 3, "delivery": nil, "packSize": 1, "boxSize": 12,
		"variants": A{M{"id": bottle, "label": "750 ml", "swatch": nil, "price": 28.0, "stock": 5}},
	}}
}

func TestTheCatalogPageRendersWithItsTitle(t *testing.T) {
	app := newTestApp(t)

	response := app.get("/").assertOk().assertTitle(catalogTitle)

	response.assertInertia().component("Catalog/Index")
}

func TestTheCatalogPageReceivesTheProductsLikeTheAPI(t *testing.T) {
	app := newTestApp(t)
	thread, red := createThread(t)

	app.get("/").assertOk().assertInertia().component("Catalog/Index").equalsAt("products", A{M{
		"id": thread, "code": "MER-001", "name": "Hilo de coser", "brand": "Gütermann",
		"category": "Mercería", "image": "/products/hilo.png", "variantType": "Color",
		"discount": 10, "rating": 4.5, "reviews": 12, "delivery": "Delivery hoy", "packSize": 12, "boxSize": 144,
		"variants": A{M{"id": red, "label": "Rojo", "swatch": "#ff0000", "price": 2.5, "stock": 40}},
	}})
}

func TestTheCatalogPageReceivesAnEmptyProductList(t *testing.T) {
	app := newTestApp(t)

	app.get("/").assertOk().assertInertia().hasCount("products", 0)
}

func TestTheQuotePageRendersWithItsTitleAndProducts(t *testing.T) {
	app := newTestApp(t)
	thread, red := createThread(t)

	app.get("/carrito").assertOk().assertTitle("Cotizador y carrito — Inv. Malpartida").
		assertInertia().
		component("Quote/Index").
		hasCount("products", 1).
		equalsAt("products.0.id", thread).
		equalsAt("products.0.variants.0.id", red)
}

func TestUnknownPagesRenderNotFound(t *testing.T) {
	app := newTestApp(t)

	app.get("/no-existe").assertNotFound().assertInertia().
		component("Error").
		equalsAt("error", M{"status": 404, "message": "Not Found"})
}

func TestThePosPageRendersWithItsTitleAndProducts(t *testing.T) {
	app := newTestApp(t)
	rum, bottle := createRum(t)

	app.get("/pos").assertOk().assertTitle("POS · Ventas mostrador — Inv. Malpartida").
		assertInertia().component("Pos/Index").equalsAt("products", rumJSON(rum, bottle))
}

func TestThePosPageReceivesAnEmptyProductList(t *testing.T) {
	app := newTestApp(t)

	app.get("/pos").assertOk().assertInertia().component("Pos/Index").hasCount("products", 0)
}

func TestTheInventoryPageRendersWithItsTitleAndProducts(t *testing.T) {
	app := newTestApp(t)
	rum, bottle := createRum(t)

	app.get("/inventario").assertOk().assertTitle("Inventario y stock — Inv. Malpartida").
		assertInertia().component("Inventory/Index").equalsAt("products", rumJSON(rum, bottle))
}

func TestTheInventoryPageReceivesAnEmptyProductList(t *testing.T) {
	app := newTestApp(t)

	app.get("/inventario").assertOk().assertInertia().component("Inventory/Index").hasCount("products", 0)
}

func TestTheStreetRoutePageRendersWithItsTitleAndNoActiveRoute(t *testing.T) {
	app := newTestApp(t)
	rum, bottle := createRum(t)

	app.get("/ruta").assertOk().assertTitle("Control de Ventas de Calle y Ruta — Inv. Malpartida").
		assertInertia().
		component("StreetRoute/Index").
		hasCount("products", 1).
		equalsAt("products.0.id", rum).
		equalsAt("products.0.variants.0.id", bottle).
		equalsAt("activeRoute", nil)
}

func TestTheStreetRoutePageReceivesTheActiveRouteLikeTheAPI(t *testing.T) {
	app := newTestApp(t)
	_, bottle := createRum(t)
	route := insert(t, "routes", M{"name": "Ruta Belén", "status": "active", "created_at": mustTime(t, "2026-12-02T15:04:05.123Z")})
	item := insert(t, "route_items", M{
		"route_id": route, "variant_id": bottle, "product_name": "Ron Cartavio", "variant_label": "750 ml",
		"unit_price": "28.00", "quantity_out": 4,
	})

	expected := M{
		"id":        route,
		"name":      "Ruta Belén",
		"createdAt": "2026-12-02T15:04:05.123Z",
		"items": A{M{
			"id": item, "variantId": bottle, "productName": "Ron Cartavio", "variantLabel": "750 ml",
			"unitPrice": 28.0, "quantityOut": 4,
		}},
	}

	app.get("/ruta").assertOk().assertInertia().component("StreetRoute/Index").equalsAt("activeRoute", expected)
	app.get("/api/routes/active").assertOk().assertExactJSON(expected)
}

func TestTheDashboardPageRendersTheCurrentWeekByDefault(t *testing.T) {
	app := newTestApp(t)
	app.travelTo("2026-12-10T15:00:00Z")

	app.get("/dashboard").assertOk().assertTitle(dashboardTitle).
		assertInertia().
		component("Dashboard/Index").
		equalsAt("range", M{"key": "week", "from": "2026-12-07", "to": "2026-12-13", "bucket": "day"}).
		hasCount("data.series", 7).
		equalsAt("data.summary", M{"tickets": 0, "total": 0.0, "cash": 0.0, "yape": 0.0}).
		missing("products")
}

func TestTheDashboardPageReceivesTheSameRangeAndDataAsTheAPI(t *testing.T) {
	app := newTestApp(t)
	app.travelTo("2026-12-10T15:00:00Z")
	createRum(t)

	for _, query := range []string{"?range=month", "?range=custom&from=2026-12-01&to=2026-12-05", "?range=custom&from=bad"} {
		api := app.get("/api/dashboard" + query).assertOk().json().(map[string]any)

		app.get("/dashboard"+query).assertOk().assertTitle(dashboardTitle).
			assertInertia().
			component("Dashboard/Index").
			equalsAt("range", api["range"]).
			equalsAt("data", api["data"])
	}

	app.get("/dashboard?range=month").assertInertia().
		equalsAt("range", M{"key": "month", "from": "2026-12-01", "to": "2026-12-31", "bucket": "week"})
}
