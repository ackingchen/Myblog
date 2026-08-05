# Fixed Homepage Playlist Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the public music page with a fixed NetEase Cloud Music playlist player embedded in the homepage hero.

**Architecture:** The Vue app calls only same-origin `/api/music/*` endpoints. The Go server owns the fixed playlist ID (`18144070114`), normalizes the NetEase API payload, verifies a requested track belongs to that playlist, and caches playlist metadata plus short-lived audio URLs. The shared Pinia player resolves each audio URL just before playback, while a new homepage panel controls the same persistent player used by the bottom dock.

**Tech Stack:** Vue 3, Pinia, Axios, Vitest, Go, Gin, standard-library HTTP client, NetEaseCloudMusicApiEnhanced.

---

### Task 1: Lock Down the Backend Contract

**Files:**
- Create: `server/internal/handlers/music_test.go`
- Modify: `server/internal/config/config.go`
- Modify: `server/main.go`

- [ ] **Step 1: Write failing request-handler tests**

Create an `httptest` NetEase upstream that returns a playlist payload and a song URL payload. Assert that `GET /api/music/playlist` returns normalized `id`, `title`, `artist`, `album`, `cover`, and duration-in-seconds fields; that a fixed playlist endpoint cache prevents a duplicate upstream request; and that `GET /api/music/songs/:id/url` rejects malformed or non-playlist song IDs before it reaches the upstream.

- [ ] **Step 2: Run the focused Go test and verify it fails because the music handler does not exist**

Run: `go test ./internal/handlers -run TestMusic -count=1`

- [ ] **Step 3: Implement the minimal service-owned proxy**

Add config for `NCM_API_BASE_URL` and `NCM_PLAYLIST_ID`. Add a `music.go` handler that uses a timeout-bound HTTP client, calls only the configured base URL, normalizes the upstream JSON, holds a five-minute playlist cache and five-minute URL cache, and returns generic upstream failures. Mount `GET /api/music/playlist` and `GET /api/music/songs/:id/url` under the existing public API group with the existing rate limiter.

- [ ] **Step 4: Re-run the focused Go test and verify it passes**

Run: `go test ./internal/handlers -run TestMusic -count=1`

### Task 2: Make the Shared Player Resolve NetEase Sources Safely

**Files:**
- Modify: `web/src/api/index.js`
- Modify: `web/src/stores/player.js`
- Modify: `web/src/stores/player.test.js`

- [ ] **Step 1: Write a failing store test**

Mock `api.musicPlaylist` and `api.musicSource`. Verify the store loads the returned playlist tracks and, when asked to play a track, asks the source endpoint for that track ID instead of assigning an untrusted `track.src` directly. Verify a source response that arrives after changing tracks cannot replace the newer current track.

- [ ] **Step 2: Run the focused Vitest file and verify it fails because the music API methods and source-resolution flow do not exist**

Run: `npm test -- --run src/stores/player.test.js`

- [ ] **Step 3: Implement the smallest shared-player changes**

Add `musicPlaylist()` and `musicSource(id)` API methods. Keep playlist metadata in the store, deduplicate initial playlist loads, and use a monotonically increasing source request token so stale audio URL requests are ignored. Preserve volume, mode, persistent audio, and the existing dock behavior.

- [ ] **Step 4: Re-run the focused Vitest file and verify it passes**

Run: `npm test -- --run src/stores/player.test.js`

### Task 3: Replace the Homepage Hero Panel

**Files:**
- Create: `web/src/components/HomeMusicPanel.vue`
- Create: `web/src/components/HomeMusicPanel.test.js`
- Modify: `web/src/views/HomeView.vue`

- [ ] **Step 1: Write a failing component test**

Mount the panel against a Pinia store populated with one playlist track. Assert it exposes a labelled play control, sends its index to `player.playAt`, displays the playlist title and active track, and gives failure/retry states a reachable retry control.

- [ ] **Step 2: Run the focused Vitest file and verify it fails because the panel is absent**

Run: `npm test -- --run src/components/HomeMusicPanel.test.js`

- [ ] **Step 3: Implement the responsive home panel**

Replace `home-hero__edition` with a panel that shares the persistent player store, shows album art and current metadata, has previous/play/next controls, a compact selectable list, and loading/error/empty states. Start with a single-column mobile layout and enhance at the project’s 48rem breakpoint. Maintain 44px interaction targets and avoid nested card surfaces.

- [ ] **Step 4: Re-run the focused Vitest file and verify it passes**

Run: `npm test -- --run src/components/HomeMusicPanel.test.js`

### Task 4: Remove the Public Music Route

**Files:**
- Delete: `web/src/views/MusicView.vue`
- Modify: `web/src/router/index.js`
- Modify: `web/src/components/AppHeader.vue`
- Modify: `web/src/components/AppFooter.vue`
- Modify: `web/src/views/PublicViews.test.js`
- Modify: `web/src/components/AppHeader.test.js`
- Modify: `web/src/components/ReadableSurfaces.test.js`
- Modify: `web/tests/e2e-smoke.mjs`
- Modify: `web/tests/e2e-smoke-contract.test.js`
- Modify: `web/tests/test_e2e_smoke.py`

- [ ] **Step 1: Write failing route and public-view assertions**

Assert `/music` is not a public route or navigation link and assert the homepage panel controls the shared player. Update smoke test contracts so the public route matrix has no `music` entry and audio playback begins from the home panel.

- [ ] **Step 2: Run focused route/public tests and verify the old route assumptions fail**

Run: `npm test -- --run src/views/PublicViews.test.js src/components/AppHeader.test.js tests/e2e-smoke-contract.test.js`

- [ ] **Step 3: Remove the public page and adjust tests**

Delete only the public `MusicView.vue` route and navigation links. Keep `/admin/music`, its API endpoints, and the administrator’s local track management untouched.

- [ ] **Step 4: Re-run focused frontend tests and verify they pass**

Run: `npm test -- --run src/views/PublicViews.test.js src/components/AppHeader.test.js tests/e2e-smoke-contract.test.js`

### Task 5: Document and Verify Runtime Behavior

**Files:**
- Modify: `server/.env.example`
- Modify: `README.md`

- [ ] **Step 1: Document the local three-service startup**

Add the NetEase API port (`3001`) and its `pnpm install` / `pnpm start` command to the root README. Document `NCM_API_BASE_URL` and the fixed `NCM_PLAYLIST_ID`; keep cookie configuration out of the browser and do not enable third-party unblocking by default.

- [ ] **Step 2: Run verification**

Run: `go test ./...`, `go vet ./...`, `npm test -- --run`, and `npm run build`. Start the Go service, Vite, and NetEase API, then use Playwright to check the homepage panel at 375px, 768px, 1024px, and 1440px, including playback controls and the absence of horizontal overflow.
