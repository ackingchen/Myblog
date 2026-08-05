package main

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestConfigureGinModeUsesExplicitRelease(t *testing.T) {
	previous := gin.Mode()
	t.Cleanup(func() { gin.SetMode(previous) })
	gin.SetMode(gin.DebugMode)

	configureGinMode(gin.ReleaseMode)

	if got := gin.Mode(); got != gin.ReleaseMode {
		t.Fatalf("got mode %q want %q", got, gin.ReleaseMode)
	}
}

func TestConfigureGinModeDefaultsToRelease(t *testing.T) {
	previous := gin.Mode()
	t.Cleanup(func() { gin.SetMode(previous) })
	gin.SetMode(gin.DebugMode)

	configureGinMode("")

	if got := gin.Mode(); got != gin.ReleaseMode {
		t.Fatalf("got mode %q want %q", got, gin.ReleaseMode)
	}
}

func TestFrontendStaticFilesAreServedBeforeSPAFallback(t *testing.T) {
	gin.SetMode(gin.TestMode)
	dist := t.TempDir()
	if err := os.Mkdir(filepath.Join(dist, "assets"), 0o755); err != nil {
		t.Fatalf("create assets directory: %v", err)
	}
	fixtures := map[string]string{
		"index.html":  "<!doctype html><title>task8 spa</title>",
		"favicon.svg": `<svg id="task8-favicon"></svg>`,
		"icons.svg":   `<svg id="task8-icons"></svg>`,
	}
	for name, body := range fixtures {
		if err := os.WriteFile(filepath.Join(dist, name), []byte(body), 0o600); err != nil {
			t.Fatalf("write %s: %v", name, err)
		}
	}

	router := gin.New()
	mountFrontend(router, dist)

	for _, name := range []string{"favicon.svg", "icons.svg"} {
		recorder := httptest.NewRecorder()
		router.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/"+name, nil))
		if recorder.Code != http.StatusOK {
			t.Fatalf("/%s status = %d, want 200", name, recorder.Code)
		}
		if got := strings.TrimSpace(recorder.Body.String()); got != fixtures[name] {
			t.Fatalf("/%s body = %q, want %q", name, got, fixtures[name])
		}
		if contentType := recorder.Header().Get("Content-Type"); !strings.HasPrefix(contentType, "image/svg+xml") {
			t.Fatalf("/%s content type = %q, want image/svg+xml", name, contentType)
		}
	}

	for _, target := range []string{"/api/missing", "/uploads/missing.png"} {
		recorder := httptest.NewRecorder()
		router.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, target, nil))
		if recorder.Code != http.StatusNotFound {
			t.Fatalf("%s status = %d, want 404", target, recorder.Code)
		}
		if strings.Contains(recorder.Body.String(), fixtures["index.html"]) {
			t.Fatalf("%s was intercepted by the SPA fallback", target)
		}
	}

	recorder := httptest.NewRecorder()
	router.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/client-route", nil))
	if recorder.Code != http.StatusOK || !strings.Contains(recorder.Body.String(), fixtures["index.html"]) {
		t.Fatalf("SPA fallback status/body = %d %q", recorder.Code, recorder.Body.String())
	}
}
