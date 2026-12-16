package main

import (
	"html/template"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"

	inertia "github.com/romsar/gonertia/v3"
)

// server wires the shop's pages and JSON API onto a ServeMux, with the same paths, components and error contract
// as the other implementations.
type server struct {
	shop      *shop
	inertia   *inertia.Inertia
	publicDir string
}

func (s *server) handler() http.Handler {
	pages := http.NewServeMux()
	pages.HandleFunc("GET /{$}", s.productsPage("Catalog/Index",
		"Inversiones Malpartida — Mercería, Librería y Licores en San Martín de Pangoa"))
	pages.HandleFunc("GET /carrito", s.productsPage("Quote/Index", "Cotizador y carrito — Inv. Malpartida"))
	pages.HandleFunc("GET /pos", s.productsPage("Pos/Index", "POS · Ventas mostrador — Inv. Malpartida"))
	pages.HandleFunc("GET /inventario", s.productsPage("Inventory/Index", "Inventario y stock — Inv. Malpartida"))
	pages.HandleFunc("GET /ruta", s.streetRoutePage)
	pages.HandleFunc("GET /dashboard", s.dashboardPage)
	pages.HandleFunc("/", s.staticOrNotFound)

	mux := http.NewServeMux()
	mux.HandleFunc("GET /up", func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusOK) })
	s.mapAPI(mux)
	mux.Handle("/", s.inertia.Middleware(pages))
	return s.recoverPanics(mux)
}

// mapAPI registers the JSON API. A known path with an unused method falls through to the /api/ pattern, so every
// unknown method/path pair gets the JSON 404 like the Node servers (ServeMux never answers 405 here).
func (s *server) mapAPI(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/products", func(w http.ResponseWriter, r *http.Request) {
		products, err := s.shop.products(r.Context())
		if err != nil {
			panic(err)
		}
		writeJSON(w, http.StatusOK, products)
	})
	mux.HandleFunc("GET /api/routes/active", func(w http.ResponseWriter, r *http.Request) {
		route, err := s.shop.activeRoute(r.Context())
		if err != nil {
			panic(err)
		}
		writeJSON(w, http.StatusOK, route) // A nil route is the JSON literal null.
	})
	mux.HandleFunc("GET /api/dashboard", func(w http.ResponseWriter, r *http.Request) {
		dateRange := s.shop.dashboardRange(r.URL.Query())
		data, err := s.shop.dashboard(r.Context(), dateRange)
		if err != nil {
			s.shop.logger.Error("GET /api/dashboard failed", "error", err)
			writeInternalError(w)
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"range": dateRange, "data": data})
	})

	mux.HandleFunc("POST /api/sales", func(w http.ResponseWriter, r *http.Request) {
		writeAction(w, r, func(body any) (any, error) {
			ticket, err := s.shop.registerSale(r.Context(), body)
			return map[string]any{"ok": true, "ticket": ticket}, err
		})
	})
	mux.HandleFunc("POST /api/products", func(w http.ResponseWriter, r *http.Request) {
		writeAction(w, r, func(body any) (any, error) {
			return okResult{true}, s.shop.createProduct(r.Context(), body)
		})
	})
	mux.HandleFunc("PUT /api/products/{id}", func(w http.ResponseWriter, r *http.Request) {
		writeAction(w, r, func(body any) (any, error) {
			return okResult{true}, s.shop.updateProduct(r.Context(), r.PathValue("id"), body)
		})
	})
	mux.HandleFunc("POST /api/stock-entries", func(w http.ResponseWriter, r *http.Request) {
		writeAction(w, r, func(body any) (any, error) {
			return okResult{true}, s.shop.addStockEntry(r.Context(), body)
		})
	})
	mux.HandleFunc("POST /api/routes", func(w http.ResponseWriter, r *http.Request) {
		writeAction(w, r, func(body any) (any, error) {
			result, err := s.shop.dispatchRoute(r.Context(), body)
			return map[string]any{"ok": true, "data": result}, err
		})
	})
	mux.HandleFunc("POST /api/routes/close", func(w http.ResponseWriter, r *http.Request) {
		writeAction(w, r, func(body any) (any, error) {
			result, err := s.shop.closeRoute(r.Context(), body)
			return map[string]any{"ok": true, "data": result}, err
		})
	})

	mux.HandleFunc("/api/", func(w http.ResponseWriter, _ *http.Request) { writeNotFound(w) })
	mux.HandleFunc("/api", func(w http.ResponseWriter, _ *http.Request) { writeNotFound(w) })
}

func (s *server) productsPage(component, title string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		products, err := s.shop.products(r.Context())
		if err != nil {
			panic(err)
		}
		s.render(w, r, component, title, inertia.Props{"products": products})
	}
}

func (s *server) streetRoutePage(w http.ResponseWriter, r *http.Request) {
	products, err := s.shop.products(r.Context())
	if err != nil {
		panic(err)
	}
	route, err := s.shop.activeRoute(r.Context())
	if err != nil {
		panic(err)
	}
	s.render(w, r, "StreetRoute/Index", "Control de Ventas de Calle y Ruta — Inv. Malpartida",
		inertia.Props{"products": products, "activeRoute": route})
}

func (s *server) dashboardPage(w http.ResponseWriter, r *http.Request) {
	dateRange := s.shop.dashboardRange(r.URL.Query())
	data, err := s.shop.dashboard(r.Context(), dateRange)
	if err != nil {
		panic(err)
	}
	s.render(w, r, "Dashboard/Index", "Dashboard de ventas — Inv. Malpartida",
		inertia.Props{"range": dateRange, "data": data})
}

// render answers with an Inertia page. The title travels in the head prop, which the client reads with
// serverHead: true and the root template prints when SSR is off.
func (s *server) render(w http.ResponseWriter, r *http.Request, component, title string, props inertia.Props) {
	titleTag := `<title data-inertia="title">` + template.HTMLEscapeString(title) + `</title>`
	props["head"] = []string{titleTag}
	ctx := inertia.SetTemplateDatum(r.Context(), "head", template.HTML(titleTag))
	if err := s.inertia.Render(w, r.WithContext(ctx), component, props); err != nil {
		panic(err)
	}
}

// staticOrNotFound serves files from the public directory, and the Error page for anything else.
func (s *server) staticOrNotFound(w http.ResponseWriter, r *http.Request) {
	if r.Method == http.MethodGet || r.Method == http.MethodHead {
		name := path.Clean("/" + r.URL.Path)
		file := filepath.Join(s.publicDir, filepath.FromSlash(name))
		if info, err := os.Stat(file); err == nil && !info.IsDir() && !strings.HasSuffix(name, "/hot") {
			http.ServeFile(w, r, file)
			return
		}
	}
	s.errorPage(w, r, http.StatusNotFound)
}

// errorPage renders the Error component with status as the response status.
func (s *server) errorPage(w http.ResponseWriter, r *http.Request, status int) {
	props := inertia.Props{"error": map[string]any{"status": status, "message": http.StatusText(status)}}
	if err := s.inertia.Render(&statusWriter{ResponseWriter: w, status: status}, r, "Error", props); err != nil {
		s.shop.logger.Error("error page failed", "error", err)
	}
}

// recoverPanics answers unhandled failures: the API with its JSON 500, pages with the Error component.
func (s *server) recoverPanics(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			failure := recover()
			if failure == nil || failure == http.ErrAbortHandler {
				if failure != nil {
					panic(failure)
				}
				return
			}
			s.shop.logger.Error("unhandled failure", "path", r.URL.Path, "error", failure)
			if r.URL.Path == "/api" || strings.HasPrefix(r.URL.Path, "/api/") {
				writeInternalError(w)
				return
			}
			s.errorPage(w, r, http.StatusInternalServerError)
		}()
		next.ServeHTTP(w, r)
	})
}

// statusWriter replaces whatever status the renderer writes with status.
type statusWriter struct {
	http.ResponseWriter
	status      int
	wroteHeader bool
}

func (w *statusWriter) WriteHeader(int) {
	if !w.wroteHeader {
		w.wroteHeader = true
		w.ResponseWriter.WriteHeader(w.status)
	}
}

func (w *statusWriter) Write(b []byte) (int, error) {
	w.WriteHeader(w.status)
	return w.ResponseWriter.Write(b)
}
