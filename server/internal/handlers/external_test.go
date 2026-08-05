package handlers

import (
	"io"
	"net/http"
	"strings"
	"testing"

	"buchuo/server/internal/models"
)

type roundTripperFunc func(*http.Request) (*http.Response, error)

func (f roundTripperFunc) RoundTrip(request *http.Request) (*http.Response, error) {
	return f(request)
}

func TestApplyNekosiaFallbackCoversKeepsFallbacksDistinctPerPost(t *testing.T) {
	previousClient := httpClient
	previousCache := cache
	cache = map[string]cacheEntry{}
	requests := 0
	httpClient = &http.Client{Transport: roundTripperFunc(func(request *http.Request) (*http.Response, error) {
		if got, want := request.URL.Path, "/api/v1/images/cute"; got != want {
			t.Fatalf("Nekosia path = %q, want %q", got, want)
		}
		query := request.URL.Query()
		if got, want := query.Get("count"), "1"; got != want {
			t.Fatalf("Nekosia count = %q, want %q", got, want)
		}
		if got, want := query.Get("rating"), "safe"; got != want {
			t.Fatalf("Nekosia rating = %q, want %q", got, want)
		}
		if got, want := query.Get("session"), "id"; got != want {
			t.Fatalf("Nekosia session = %q, want %q", got, want)
		}
		if got, want := query.Get("id"), "buchuoBlogPostCovers"; got != want {
			t.Fatalf("Nekosia session id = %q, want %q", got, want)
		}
		requests++
		coverName := "first"
		if requests == 2 {
			coverName = "second"
		}
		return &http.Response{
			StatusCode: http.StatusOK,
			Body: io.NopCloser(strings.NewReader(`{
				"success": true,
				"image": {
					"original": { "url": "https://cdn.example/original.webp" },
					"compressed": { "url": "https://cdn.example/` + coverName + `.webp" }
				},
				"attribution": { "artist": { "username": "Artist", "profile": "https://artist.example/profile" } },
				"source": { "url": "https://artist.example/work" }
			}`)),
			Header: make(http.Header),
		}, nil
	})}
	t.Cleanup(func() {
		httpClient = previousClient
		cache = previousCache
	})

	posts := []models.Post{
		{Base: models.Base{ID: 1}, Status: "published"},
		{Base: models.Base{ID: 2}, Status: "published"},
		{Base: models.Base{ID: 3}, Status: "published", Cover: "/uploads/custom.webp"},
		{Base: models.Base{ID: 4}, Status: "draft"},
	}

	(&Handler{}).applyNekosiaFallbackCovers(posts)

	if got, want := requests, 2; got != want {
		t.Fatalf("Nekosia requests = %d, want %d", got, want)
	}
	if got, want := posts[0].Cover, "https://cdn.example/first.webp"; got != want {
		t.Fatalf("first fallback cover = %q, want %q", got, want)
	}
	if got, want := posts[1].Cover, "https://cdn.example/second.webp"; got != want {
		t.Fatalf("second fallback cover = %q, want %q", got, want)
	}
	if posts[0].Cover == posts[1].Cover {
		t.Fatalf("fallback covers are identical: %q", posts[0].Cover)
	}
	if posts[0].CoverAttribution == nil {
		t.Fatal("fallback cover attribution is missing")
	}
	if got, want := posts[0].CoverAttribution.Artist, "Artist"; got != want {
		t.Fatalf("artist = %q, want %q", got, want)
	}
	if got, want := posts[0].CoverAttribution.URL, "https://artist.example/work"; got != want {
		t.Fatalf("artist URL = %q, want %q", got, want)
	}
	if got, want := posts[2].Cover, "/uploads/custom.webp"; got != want {
		t.Fatalf("custom cover = %q, want %q", got, want)
	}
	if posts[2].CoverAttribution != nil {
		t.Fatalf("custom cover attribution = %#v, want nil", posts[2].CoverAttribution)
	}
	if posts[3].Cover != "" || posts[3].CoverAttribution != nil {
		t.Fatalf("draft cover changed: %#v", posts[3])
	}

	secondRead := []models.Post{
		{Base: models.Base{ID: 1}, Status: "published"},
		{Base: models.Base{ID: 2}, Status: "published"},
	}
	(&Handler{}).applyNekosiaFallbackCovers(secondRead)
	if got, want := requests, 2; got != want {
		t.Fatalf("cached article covers made %d requests, want %d", got, want)
	}
	if secondRead[0].Cover != posts[0].Cover || secondRead[1].Cover != posts[1].Cover {
		t.Fatalf("cached covers changed: %#v", secondRead)
	}
}
