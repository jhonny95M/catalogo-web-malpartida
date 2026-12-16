package main

import (
	"context"
	"encoding/json"
	"fmt"
	"html"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"reflect"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// The HTTP feature tests ported from rust/tests (through dotnet/tests). Tests never touch the shared catalogo
// database: they use catalogo_go_test (or TEST_DATABASE_URL), created on demand from db/init/01-schema.sql, and
// every test starts on empty tables with the real clock.

const defaultTestDatabaseURL = "postgres://catalogo:catalogo@127.0.0.1:5432/catalogo_go_test"

type (
	M = map[string]any
	A = []any
)

var (
	testPool      *pgxpool.Pool
	testPublicDir string
	testTables    = []string{"products", "variants", "sales", "sale_items", "routes", "route_items", "stock_entries"}
)

func TestMain(m *testing.M) {
	os.Exit(runTests(m))
}

func runTests(m *testing.M) int {
	ctx := context.Background()
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		url = defaultTestDatabaseURL
	}
	config, err := pgxpool.ParseConfig(url)
	if err != nil {
		fmt.Fprintln(os.Stderr, "TEST_DATABASE_URL:", err)
		return 1
	}
	if config.ConnConfig.Database == "catalogo" {
		fmt.Fprintln(os.Stderr, "Tests never use the shared catalogo database; point TEST_DATABASE_URL elsewhere.")
		return 1
	}
	if err := ensureTestDatabase(ctx, config); err != nil {
		fmt.Fprintln(os.Stderr, "test database:", err)
		return 1
	}
	testPool, err = pgxpool.NewWithConfig(ctx, config)
	if err != nil {
		fmt.Fprintln(os.Stderr, "test database:", err)
		return 1
	}
	defer testPool.Close()

	// A stand-in build so the tests never depend on `npm run build`.
	testPublicDir, err = os.MkdirTemp("", "catalogo-go-public-")
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		return 1
	}
	defer os.RemoveAll(testPublicDir)
	manifest := `{"resources/js/app.ts":{"file":"assets/app.js","css":["assets/app.css"]}}`
	if err := os.MkdirAll(filepath.Join(testPublicDir, "build"), 0o755); err != nil {
		fmt.Fprintln(os.Stderr, err)
		return 1
	}
	if err := os.WriteFile(filepath.Join(testPublicDir, "build", "manifest.json"), []byte(manifest), 0o644); err != nil {
		fmt.Fprintln(os.Stderr, err)
		return 1
	}

	return m.Run()
}

// ensureTestDatabase creates the database when it is missing and applies the idempotent shared schema.
func ensureTestDatabase(ctx context.Context, config *pgxpool.Config) error {
	admin := config.ConnConfig.Copy()
	admin.Database = "postgres"
	conn, err := pgx.ConnectConfig(ctx, admin)
	if err != nil {
		return err
	}
	var exists bool
	err = conn.QueryRow(ctx, "select exists (select 1 from pg_database where datname = $1)", config.ConnConfig.Database).Scan(&exists)
	if err == nil && !exists {
		_, err = conn.Exec(ctx, "create database "+pgx.Identifier{config.ConnConfig.Database}.Sanitize())
	}
	conn.Close(ctx)
	if err != nil {
		return err
	}

	schema, err := os.ReadFile(filepath.Join("..", "db", "init", "01-schema.sql"))
	if err != nil {
		return err
	}
	conn, err = pgx.ConnectConfig(ctx, config.ConnConfig)
	if err != nil {
		return err
	}
	defer conn.Close(ctx)
	_, err = conn.Exec(ctx, string(schema))
	return err
}

// testApp is the app wired to the test database, without SSR, and with a clock the test can freeze.
type testApp struct {
	t       *testing.T
	handler http.Handler
	frozen  *time.Time
}

func newTestApp(t *testing.T) *testApp {
	t.Helper()
	ctx := context.Background()
	if _, err := testPool.Exec(ctx, "truncate "+strings.Join(testTables, ", ")+" restart identity"); err != nil {
		t.Fatal(err)
	}

	app := &testApp{t: t}
	i, err := newInertia("templates/app.html", testPublicDir, false, "")
	if err != nil {
		t.Fatal(err)
	}
	s := &server{
		shop: &shop{
			db: testPool,
			now: func() time.Time {
				if app.frozen != nil {
					return *app.frozen
				}
				return time.Now()
			},
			logger: slog.New(slog.NewTextHandler(io.Discard, nil)),
		},
		inertia:   i,
		publicDir: testPublicDir,
	}
	app.handler = s.handler()
	return app
}

// travelTo freezes the app clock, like app.travel_to in the Rust tests.
func (a *testApp) travelTo(timestamp string) {
	at := mustTime(a.t, timestamp)
	a.frozen = &at
}

func mustTime(t *testing.T, timestamp string) time.Time {
	t.Helper()
	at, err := time.Parse(time.RFC3339Nano, timestamp)
	if err != nil {
		t.Fatal(err)
	}
	return at
}

func (a *testApp) get(path string) *testResponse    { return a.send(http.MethodGet, path, "", false) }
func (a *testApp) delete(path string) *testResponse { return a.send(http.MethodDelete, path, "", false) }
func (a *testApp) patch(path string) *testResponse  { return a.send(http.MethodPatch, path, "", false) }
func (a *testApp) post(path string, body any) *testResponse {
	return a.send(http.MethodPost, path, mustJSON(a.t, body), true)
}
func (a *testApp) put(path string, body any) *testResponse {
	return a.send(http.MethodPut, path, mustJSON(a.t, body), true)
}

// sendRaw sends body verbatim as application/json.
func (a *testApp) sendRaw(method, path, body string) *testResponse { return a.send(method, path, body, true) }

func (a *testApp) send(method, path, body string, isJSON bool) *testResponse {
	a.t.Helper()
	request := httptest.NewRequest(method, path, strings.NewReader(body))
	if isJSON {
		request.Header.Set("Content-Type", "application/json")
	}
	recorder := httptest.NewRecorder()
	a.handler.ServeHTTP(recorder, request)
	return &testResponse{t: a.t, status: recorder.Code, body: recorder.Body.String()}
}

func mustJSON(t *testing.T, value any) string {
	t.Helper()
	raw, err := json.Marshal(value)
	if err != nil {
		t.Fatal(err)
	}
	return string(raw)
}

type testResponse struct {
	t      *testing.T
	status int
	body   string
}

func (r *testResponse) json() any {
	r.t.Helper()
	var value any
	if err := json.Unmarshal([]byte(r.body), &value); err != nil {
		r.t.Fatalf("the response is not JSON: %v\n%s", err, r.body)
	}
	return value
}

func (r *testResponse) assertStatus(expected int) *testResponse {
	r.t.Helper()
	if r.status != expected {
		r.t.Fatalf("expected status %d but got %d: %s", expected, r.status, r.body)
	}
	return r
}

func (r *testResponse) assertOk() *testResponse         { r.t.Helper(); return r.assertStatus(http.StatusOK) }
func (r *testResponse) assertBadRequest() *testResponse { r.t.Helper(); return r.assertStatus(http.StatusBadRequest) }
func (r *testResponse) assertNotFound() *testResponse   { r.t.Helper(); return r.assertStatus(http.StatusNotFound) }

// assertExactJSON is assert_exact_json: the same document, with numbers compared by value (3 equals 3.0).
func (r *testResponse) assertExactJSON(expected any) *testResponse {
	r.t.Helper()
	assertJSONEqual(r.t, expected, r.json())
	return r
}

// assertJSON is assert_json: every member of expected appears in the response.
func (r *testResponse) assertJSON(expected any) *testResponse {
	r.t.Helper()
	actual := r.json()
	if path, ok := containsJSON(normalizeJSON(r.t, expected), actual, "$"); !ok {
		r.t.Fatalf("JSON differs at %s.\nExpected subset: %s\nActual: %s", path, mustJSON(r.t, expected), r.body)
	}
	return r
}

var (
	pageScript = regexp.MustCompile(`(?s)<script[^>]*data-page="app"[^>]*>(.*?)</script>`)
	titleTag   = regexp.MustCompile(`(?s)<title[^>]*>(.*?)</title>`)
)

// assertInertia is the Inertia page object embedded in the HTML response.
func (r *testResponse) assertInertia() *inertiaPage {
	r.t.Helper()
	match := pageScript.FindStringSubmatch(r.body)
	if match == nil {
		r.t.Fatalf("the response is not an Inertia page: %s", r.body)
	}
	var page map[string]any
	if err := json.Unmarshal([]byte(match[1]), &page); err != nil {
		r.t.Fatal(err)
	}
	return &inertiaPage{t: r.t, page: page}
}

// title is the document title, like assert_head().title.
func (r *testResponse) title() string {
	r.t.Helper()
	match := titleTag.FindStringSubmatch(r.body)
	if match == nil {
		r.t.Fatalf("the response has no <title>: %s", r.body)
	}
	return html.UnescapeString(match[1])
}

func (r *testResponse) assertTitle(expected string) *testResponse {
	r.t.Helper()
	if title := r.title(); title != expected {
		r.t.Fatalf("expected title %q but got %q", expected, title)
	}
	return r
}

type inertiaPage struct {
	t    *testing.T
	page map[string]any
}

func (p *inertiaPage) component(expected string) *inertiaPage {
	p.t.Helper()
	if p.page["component"] != expected {
		p.t.Fatalf("expected component %q but got %v", expected, p.page["component"])
	}
	return p
}

func (p *inertiaPage) equalsAt(path string, expected any) *inertiaPage {
	p.t.Helper()
	actual, ok := p.resolve(path)
	if !ok {
		p.t.Fatalf("prop %s is missing", path)
	}
	assertJSONEqual(p.t, expected, actual)
	return p
}

func (p *inertiaPage) hasCount(path string, count int) *inertiaPage {
	p.t.Helper()
	actual, ok := p.resolve(path)
	items, isArray := actual.([]any)
	if !ok || !isArray {
		p.t.Fatalf("prop %s is not an array", path)
	}
	if len(items) != count {
		p.t.Fatalf("prop %s has %d items, expected %d", path, len(items), count)
	}
	return p
}

func (p *inertiaPage) missing(path string) *inertiaPage {
	p.t.Helper()
	if _, ok := p.resolve(path); ok {
		p.t.Fatalf("prop %s should be missing", path)
	}
	return p
}

func (p *inertiaPage) resolve(path string) (any, bool) {
	var node any = p.page["props"]
	for _, segment := range strings.Split(path, ".") {
		switch value := node.(type) {
		case map[string]any:
			child, ok := value[segment]
			if !ok {
				return nil, false
			}
			node = child
		case []any:
			index, err := strconv.Atoi(segment)
			if err != nil || index < 0 || index >= len(value) {
				return nil, false
			}
			node = value[index]
		default:
			return nil, false
		}
	}
	return node, true
}

// normalizeJSON round-trips value through JSON so Go values compare like decoded documents.
func normalizeJSON(t *testing.T, value any) any {
	t.Helper()
	var normalized any
	if err := json.Unmarshal([]byte(mustJSON(t, value)), &normalized); err != nil {
		t.Fatal(err)
	}
	return normalized
}

func assertJSONEqual(t *testing.T, expected, actual any) {
	t.Helper()
	want, got := normalizeJSON(t, expected), normalizeJSON(t, actual)
	if !reflect.DeepEqual(want, got) {
		t.Fatalf("JSON differs.\nExpected: %s\nActual:   %s", mustJSON(t, want), mustJSON(t, got))
	}
}

func containsJSON(expected, actual any, path string) (string, bool) {
	switch want := expected.(type) {
	case map[string]any:
		got, ok := actual.(map[string]any)
		if !ok {
			return path, false
		}
		keys := make([]string, 0, len(want))
		for key := range want {
			keys = append(keys, key)
		}
		sort.Strings(keys)
		for _, key := range keys {
			child, present := got[key]
			if !present {
				return path + "." + key, false
			}
			if at, ok := containsJSON(want[key], child, path+"."+key); !ok {
				return at, false
			}
		}
		return "", true
	case []any:
		got, ok := actual.([]any)
		if !ok || len(got) != len(want) {
			return path, false
		}
		for i := range want {
			if at, ok := containsJSON(want[i], got[i], fmt.Sprintf("%s[%d]", path, i)); !ok {
				return at, false
			}
		}
		return "", true
	default:
		return path, reflect.DeepEqual(expected, actual)
	}
}

// Direct access to the test database for seeding rows and asserting on what was persisted.

// insert inserts a row with the given columns (omitted columns take their defaults) and returns its id.
func insert(t *testing.T, table string, values M) int {
	t.Helper()
	columns := make([]string, 0, len(values))
	for column := range values {
		columns = append(columns, column)
	}
	sort.Strings(columns)
	placeholders := make([]string, len(columns))
	args := make([]any, len(columns))
	for i, column := range columns {
		placeholders[i] = fmt.Sprintf("$%d", i+1)
		args[i] = values[column]
	}
	sql := fmt.Sprintf("insert into %s (%s) values (%s) returning id", table, strings.Join(columns, ", "), strings.Join(placeholders, ", "))
	var id int
	if err := testPool.QueryRow(context.Background(), sql, args...).Scan(&id); err != nil {
		t.Fatalf("%s: %v", sql, err)
	}
	return id
}

// rows returns every row of the query with integers as int and SQL nulls as nil.
func rows(t *testing.T, sql string, args ...any) [][]any {
	t.Helper()
	result, err := testPool.Query(context.Background(), sql, args...)
	if err != nil {
		t.Fatal(err)
	}
	defer result.Close()
	all := [][]any{}
	for result.Next() {
		values, err := result.Values()
		if err != nil {
			t.Fatal(err)
		}
		for i, value := range values {
			switch n := value.(type) {
			case int16:
				values[i] = int(n)
			case int32:
				values[i] = int(n)
			case int64:
				values[i] = int(n)
			}
		}
		all = append(all, values)
	}
	if err := result.Err(); err != nil {
		t.Fatal(err)
	}
	return all
}

func single(t *testing.T, sql string, args ...any) []any {
	t.Helper()
	all := rows(t, sql, args...)
	if len(all) != 1 {
		t.Fatalf("expected one row from %s but got %d", sql, len(all))
	}
	return all[0]
}

func scalar(t *testing.T, sql string, args ...any) any {
	t.Helper()
	return single(t, sql, args...)[0]
}

func assertCount(t *testing.T, table string, expected int) {
	t.Helper()
	if count := scalar(t, "select count(*) from "+table); count != expected {
		t.Fatalf("expected %d rows in %s but found %v", expected, table, count)
	}
}

func assertEmpty(t *testing.T, table string) { t.Helper(); assertCount(t, table, 0) }

// assertHas is assert_database_has: some row matches every column of where.
func assertHas(t *testing.T, table string, where M) {
	t.Helper()
	columns := make([]string, 0, len(where))
	for column := range where {
		columns = append(columns, column)
	}
	sort.Strings(columns)
	conditions := []string{}
	args := []any{}
	for _, column := range columns {
		if where[column] == nil {
			conditions = append(conditions, column+" is null")
			continue
		}
		args = append(args, where[column])
		conditions = append(conditions, fmt.Sprintf("%s = $%d", column, len(args)))
	}
	sql := fmt.Sprintf("select count(*) from %s where %s", table, strings.Join(conditions, " and "))
	if count := scalar(t, sql, args...); count == 0 {
		t.Fatalf("no row in %s matches %s %v", table, sql, args)
	}
}

func assertRows(t *testing.T, expected, actual [][]any) {
	t.Helper()
	if !reflect.DeepEqual(expected, actual) {
		t.Fatalf("rows differ.\nExpected: %#v\nActual:   %#v", expected, actual)
	}
}

func assertEqual(t *testing.T, expected, actual any) {
	t.Helper()
	if !reflect.DeepEqual(expected, actual) {
		t.Fatalf("expected %#v but got %#v", expected, actual)
	}
}

func stockOf(t *testing.T, variantID int) int {
	t.Helper()
	return scalar(t, "select stock from variants where id = $1", variantID).(int)
}

// notFoundJSON is the API's JSON 404.
var notFoundJSON = M{"ok": false, "error": "Recurso no encontrado."}

func errorJSON(message string) M { return M{"ok": false, "error": message} }
