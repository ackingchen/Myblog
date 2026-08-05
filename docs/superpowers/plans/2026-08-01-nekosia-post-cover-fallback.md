# Nekosia Post Cover Fallback Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give public, published posts without a custom cover a cached safe Nekosia image and visible artist attribution.

**Architecture:** Keep database-backed `cover` values unchanged. During public post decoration, resolve one cached Nekosia `cute`/`safe` image and attach it only to published posts with an empty cover, together with response-only attribution metadata. Vue renders that metadata next to every fallback image so the source API's attribution requirement is met.

**Tech Stack:** Go, Gin, GORM, Vue 3, Vitest, Go testing package.

**Risk assessment:** BFRI = (4 architectural fit + 5 testability) - (2 logic complexity + 1 data risk + 2 operational risk) = 4. The implementation is moderate risk because it introduces a rate-limited external dependency; use a six-hour server cache and preserve the existing empty-cover UI when the provider is unavailable.

---

### Task 1: Prove the backend response contract

**Files:**
- Create: `server/internal/handlers/external_test.go`
- Modify: `server/internal/models/models.go`
- Modify: `server/internal/handlers/external.go`
- Modify: `server/internal/handlers/common.go`

- [x] **Step 1: Write the failing test**

```go
func TestApplyNekosiaFallbackCoversOnlyPublishedPosts(t *testing.T) {
    // Stub the fixed Nekosia URL with a safe image response containing
    // `image.compressed.url`, artist username, profile, and source URL.
    posts := []models.Post{
        {Base: models.Base{ID: 1}, Status: "published"},
        {Base: models.Base{ID: 2}, Status: "published", Cover: "/uploads/custom.webp"},
        {Base: models.Base{ID: 3}, Status: "draft"},
    }

    (&Handler{}).applyNekosiaFallbackCovers(posts)

    if posts[0].Cover != "https://cdn.example/fallback.webp" {
        t.Fatalf("fallback cover = %q", posts[0].Cover)
    }
    if posts[0].CoverAttribution == nil || posts[0].CoverAttribution.Artist != "Artist" {
        t.Fatalf("fallback attribution = %#v", posts[0].CoverAttribution)
    }
    if posts[1].Cover != "/uploads/custom.webp" || posts[2].Cover != "" {
        t.Fatal("custom and draft covers must stay unchanged")
    }
}
```

- [x] **Step 2: Run the focused test and verify it fails**

Run: `go test ./internal/handlers -run TestApplyNekosiaFallbackCoversOnlyPublishedPosts -count=1`

Expected: build failure because `applyNekosiaFallbackCovers` and `CoverAttribution` do not yet exist.

- [x] **Step 3: Add the minimal response-only model and provider parser**

```go
type CoverAttribution struct {
    Artist string `json:"artist"`
    URL    string `json:"url,omitempty"`
}

// Post field: CoverAttribution *CoverAttribution `gorm:"-" json:"coverAttribution,omitempty"`
```

Parse `GET https://api.nekosia.cat/api/v1/images/cute?count=1&rating=safe`; prefer `image.compressed.url`, fall back to `image.original.url`, sanitize URLs, and cache the provider JSON for six hours. Apply the parsed image only when `Status == "published"` and `Cover` is empty. Leave posts unchanged when the request or payload is invalid.

- [x] **Step 4: Wire the fallback into public decoration**

```go
func (h *Handler) decorate(posts []models.Post) {
    // Existing comment/reaction derived fields.
    // ...
    h.applyNekosiaFallbackCovers(posts)
}
```

This keeps all public list, search, detail, and related-post responses consistent while preserving draft and admin responses.

- [x] **Step 5: Run the focused test and verify it passes**

Run: `go test ./internal/handlers -run TestApplyNekosiaFallbackCoversOnlyPublishedPosts -count=1`

Expected: PASS.

### Task 2: Prove visible artist attribution in the public UI

**Files:**
- Modify: `web/src/components/PostCard.test.js`
- Modify: `web/src/components/PostCard.vue`
- Modify: `web/src/views/PostDetailView.test.js`
- Modify: `web/src/views/PostDetailView.vue`

- [x] **Step 1: Write failing component tests**

```js
it('shows a linked artist credit for an API fallback cover', () => {
  const wrapper = mountCard({
    props: {
      post: {
        ...basePost,
        cover: 'https://cdn.example/fallback.webp',
        coverAttribution: { artist: 'Artist', url: 'https://artist.example/work' },
      },
    },
  })

  expect(wrapper.get('[data-cover-credit]').text()).toContain('Artist')
  expect(wrapper.get('[data-cover-credit] a').attributes('href')).toBe('https://artist.example/work')
})
```

Add an equivalent detail-page assertion with a fallback `coverAttribution` in the mocked post response.

- [x] **Step 2: Run the focused tests and verify they fail**

Run: `npm test -- PostCard.test.js PostDetailView.test.js`

Expected: the `data-cover-credit` element is missing.

- [x] **Step 3: Render credits without changing custom-cover behavior**

```vue
<a
  v-if="coverCredit?.url"
  :href="coverCredit.url"
  target="_blank"
  rel="noopener noreferrer"
  data-cover-credit
>Artwork: {{ coverCredit.artist }}</a>
<span v-else-if="coverCredit" data-cover-credit>Artwork: {{ coverCredit.artist }}</span>
```

Use a computed `coverCredit` value that returns `null` when `coverAttribution.artist` is absent. In `PostDetailView`, remove `aria-hidden` from the enclosing `figure` so its visible credit remains accessible.

- [x] **Step 4: Run the focused tests and verify they pass**

Run: `npm test -- PostCard.test.js PostDetailView.test.js`

Expected: PASS with custom covers still rendering exactly as before.

### Task 3: Validate the complete change

**Files:**
- Verify: `server/internal/handlers/external_test.go`
- Verify: `web/src/components/PostCard.test.js`
- Verify: `web/src/views/PostDetailView.test.js`

- [x] **Step 1: Run backend tests**

Run: `go test ./...`

Expected: exit code 0.

- [x] **Step 2: Run frontend tests**

Run: `npm test`

Expected: exit code 0.

- [x] **Step 3: Build the production frontend**

Run: `npm run build`

Expected: Vite build succeeds and outputs the public bundle for the Go server.

- [x] **Step 4: Verify live API behavior**

Run: `Invoke-WebRequest http://127.0.0.1:8090/api/posts`

Expected: a coverless published post returns a Nekosia CDN cover plus `coverAttribution`; custom cover URLs remain unchanged.
