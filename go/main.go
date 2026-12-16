package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"html/template"
	"log"
	"log/slog"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	inertia "github.com/romsar/gonertia/v3"
)

const viteEntry = "resources/js/app.ts"

func main() {
	logger := slog.New(slog.NewTextHandler(os.Stderr, nil))

	databaseURL := os.Getenv("DATABASE_URL")
	if databaseURL == "" {
		log.Fatal("Set DATABASE_URL to a postgres:// URL.")
	}
	pool, err := openPool(context.Background(), databaseURL)
	if err != nil {
		log.Fatal(err)
	}
	defer pool.Close()

	i, err := newInertia("templates/app.html", "public", os.Getenv("INERTIA_SSR") == "true", envOr("INERTIA_SSR_URL", ""))
	if err != nil {
		log.Fatal(err)
	}

	s := &server{
		shop:      &shop{db: pool, now: time.Now, logger: logger},
		inertia:   i,
		publicDir: "public",
	}
	address := net.JoinHostPort(envOr("HOST", "127.0.0.1"), envOr("PORT", "8090"))
	logger.Info("listening", "address", "http://"+address)
	log.Fatal(http.ListenAndServe(address, s.handler()))
}

func envOr(name, fallback string) string {
	if value := os.Getenv(name); value != "" {
		return value
	}
	return fallback
}

// openPool connects to the PostgreSQL database in url. Without pool_max_conns in the URL the pool holds up to 50
// connections, so the 50-connection benchmark never queues for one.
func openPool(ctx context.Context, url string) (*pgxpool.Pool, error) {
	config, err := pgxpool.ParseConfig(url)
	if err != nil {
		return nil, fmt.Errorf("DATABASE_URL: %w", err)
	}
	if !strings.Contains(url, "pool_max_conns") {
		config.MaxConns = 50
	}
	return pgxpool.NewWithConfig(ctx, config)
}

// newInertia builds the gonertia instance: the root template, the asset version, the Vite tags and, when ssr is
// set, server-side rendering through the Node SSR server (default http://127.0.0.1:13714).
func newInertia(templatePath, publicDir string, ssr bool, ssrURL string) (*inertia.Inertia, error) {
	manifestPath := filepath.Join(publicDir, "build", "manifest.json")
	options := []inertia.Option{}
	if _, err := os.Stat(manifestPath); err == nil {
		options = append(options, inertia.WithVersionFromFile(manifestPath))
	}
	if ssr {
		ssrURLs := []string{}
		if ssrURL != "" {
			ssrURLs = append(ssrURLs, ssrURL)
		}
		// One keep-alive connection per concurrent render instead of http.DefaultTransport's 2 idle ones.
		client := &http.Client{
			Timeout:   30 * time.Second,
			Transport: &http.Transport{MaxIdleConns: 256, MaxIdleConnsPerHost: 256, IdleConnTimeout: 90 * time.Second},
		}
		options = append(options, inertia.WithSSR(ssrURLs...), inertia.WithSSRHTTPClient(client))
	}

	i, err := inertia.NewFromFile(templatePath, options...)
	if err != nil {
		return nil, err
	}

	tags, err := viteTags(publicDir)
	if err != nil {
		return nil, err
	}
	i.ShareTemplateData("vite", tags)
	return i, nil
}

// viteTags builds the script and stylesheet tags for the Vite entry once at startup: the dev server's when
// public/hot exists, otherwise the built ones from the manifest. gonertia's own viteAssets helper reads the
// manifest from disk on every render; doing it once keeps that work out of the benchmarked request path.
func viteTags(publicDir string) (template.HTML, error) {
	if hot, err := os.ReadFile(filepath.Join(publicDir, "hot")); err == nil {
		url := strings.TrimSpace(string(hot))
		return template.HTML(fmt.Sprintf(
			`<script type="module" src="%[1]s/@vite/client"></script>`+"\n"+
				`        <script type="module" src="%[1]s/%[2]s"></script>`, url, viteEntry)), nil
	}

	raw, err := os.ReadFile(filepath.Join(publicDir, "build", "manifest.json"))
	if errors.Is(err, os.ErrNotExist) {
		return "", errors.New("public/build/manifest.json is missing: run `npm run build` or `npm run dev`")
	}
	if err != nil {
		return "", err
	}
	type chunk struct {
		File    string   `json:"file"`
		CSS     []string `json:"css"`
		Imports []string `json:"imports"`
	}
	var manifest map[string]chunk
	if err := json.Unmarshal(raw, &manifest); err != nil {
		return "", fmt.Errorf("manifest.json: %w", err)
	}
	entry, ok := manifest[viteEntry]
	if !ok {
		return "", fmt.Errorf("manifest.json has no %s entry", viteEntry)
	}

	var tags []string
	seen := map[string]bool{}
	var addStyles func(c chunk)
	addStyles = func(c chunk) {
		for _, css := range c.CSS {
			if !seen[css] {
				seen[css] = true
				tags = append(tags, `<link rel="stylesheet" href="/build/`+css+`">`)
			}
		}
		for _, name := range c.Imports {
			if imported, ok := manifest[name]; ok && !seen[name] {
				seen[name] = true
				addStyles(imported)
				tags = append(tags, `<link rel="modulepreload" href="/build/`+imported.File+`">`)
			}
		}
	}
	addStyles(entry)
	tags = append(tags, `<script type="module" src="/build/`+entry.File+`"></script>`)
	return template.HTML(strings.Join(tags, "\n        ")), nil
}
