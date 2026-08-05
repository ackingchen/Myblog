# Home Music Lyrics Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `subagent-driven-development` (recommended) or `executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show synchronized NetEase LRC lyrics in the unused lower area of the homepage music panel.

**Architecture:** The Go music proxy will expose lyrics only for tracks in the configured fixed playlist and cache the upstream LRC response. The Pinia player store will fetch and parse lyrics independently of audio loading, ignore stale responses after a track switch, and provide timed lines to a focused Vue lyrics component. The component will render a small lyric stage with the active line centered and preserve the existing blue-and-gold glass treatment at mobile and desktop widths.

**Tech Stack:** Go/Gin, NeteaseCloudMusicApiEnhanced, Vue 3, Pinia, Vitest, scoped CSS.

---

### Task 1: Add the fixed-playlist lyrics proxy

**Files:**
- Modify: `server/main.go:123-125`
- Modify: `server/internal/handlers/music.go:40-120`
- Test: `server/internal/handlers/music_test.go`

- [ ] **Step 1: Write the failing handler test**

```go
func TestMusicLyricsReturnsCachedLRCForFixedPlaylist(t *testing.T) {
    // Mock /playlist/detail, /playlist/track/all and /lyric/new.
    // Assert GET /api/music/songs/1001/lyrics returns {"lyrics":"[00:01.00]第一句"}
    // twice while /lyric/new receives one request, and reject a non-playlist ID.
}
```

- [ ] **Step 2: Run the handler test and verify it fails**

Run: `go test ./internal/handlers -run TestMusicLyricsReturnsCachedLRCForFixedPlaylist -count=1 -v`

Expected: FAIL because `MusicLyrics` does not exist.

- [ ] **Step 3: Implement the minimal proxy**

```go
// MusicLyrics GET /api/music/songs/:id/lyrics returns LRC only for the fixed playlist.
func (h *Handler) MusicLyrics(c *gin.Context) {
    // validate the numeric ID, load the fixed playlist, reject outside IDs,
    // then call /lyric/new?id=<id> and return only lrc.lyric.
}
```

Keep the route under the existing `/api/music` group and reuse its optional authentication and rate limit. Cache raw lyric strings for `musicCacheTTL`; do not include a NetEase account cookie because lyric lookup is public.

- [ ] **Step 4: Run the handler test and verify it passes**

Run: `go test ./internal/handlers -run TestMusicLyricsReturnsCachedLRCForFixedPlaylist -count=1 -v`

Expected: PASS.

### Task 2: Make timed lyrics part of player state

**Files:**
- Modify: `web/src/api/index.js:68-70`
- Create: `web/src/utils/lyrics.js`
- Create: `web/src/utils/lyrics.test.js`
- Modify: `web/src/stores/player.js`
- Test: `web/src/stores/player.test.js`

- [ ] **Step 1: Write the failing LRC parser test**

```js
expect(parseTimedLyrics('[00:01.50]第一句\n[00:03.00][00:04.00]第二句')).toEqual([
  { time: 1.5, text: '第一句' },
  { time: 3, text: '第二句' },
  { time: 4, text: '第二句' },
])
```

- [ ] **Step 2: Run the parser test and verify it fails**

Run: `npm test -- src/utils/lyrics.test.js`

Expected: FAIL because the utility does not exist.

- [ ] **Step 3: Implement API and store behavior**

```js
musicLyrics: (id) => http.get(`/music/songs/${encodeURIComponent(id)}/lyrics`)
```

Create `parseTimedLyrics` to ignore metadata-only LRC tags, expand multiple timestamps, normalize hundredths/milliseconds, and sort timed text. In the player store, call `api.musicLyrics(track.id)` whenever a new source is loaded, cache parsed lines by track ID, and use a monotonically increasing request version so a late response for an old track cannot replace the current lyrics.

- [ ] **Step 4: Add and run the store regression test**

```js
expect(api.musicLyrics).toHaveBeenCalledWith('1001')
expect(store.lyrics).toEqual([{ time: 1, text: '第一句' }])
```

Run: `npm test -- src/utils/lyrics.test.js src/stores/player.test.js`

Expected: PASS.

### Task 3: Render the lyric stage in the homepage panel

**Files:**
- Create: `web/src/components/MusicLyrics.vue`
- Create: `web/src/components/MusicLyrics.test.js`
- Modify: `web/src/components/HomeMusicPanel.vue`
- Test: `web/src/components/HomeMusicPanel.test.js`

- [ ] **Step 1: Write the failing component test**

```js
expect(wrapper.get('[data-home-music-lyrics]').text()).toContain('第一句')
expect(wrapper.get('[data-lyric-active="true"]').text()).toBe('第二句')
```

- [ ] **Step 2: Run the component test and verify it fails**

Run: `npm test -- src/components/MusicLyrics.test.js src/components/HomeMusicPanel.test.js`

Expected: FAIL because the lyric stage is absent.

- [ ] **Step 3: Implement the lyric stage**

```vue
<MusicLyrics
  :lines="player.lyrics"
  :current-time="player.currentTime"
  :loading="player.lyricsLoading"
/>
```

Display only a short window around the current line, with the active line center-weighted, gold-accented, and readable. Use a mobile-first minimum height and flexible wrapping; at `48rem` increase breathing room without changing the music panel's column placement. Respect `prefers-reduced-motion` by removing lyric transitions.

- [ ] **Step 4: Run component tests and build**

Run: `npm test -- src/components/MusicLyrics.test.js src/components/HomeMusicPanel.test.js src/stores/player.test.js src/utils/lyrics.test.js`

Run: `npm run build`

Expected: PASS and a successful production build.

### Task 4: Verify the live application

**Files:**
- Verify: `server/internal/handlers/music.go`
- Verify: `web/src/components/HomeMusicPanel.vue`

- [ ] **Step 1: Run all affected backend tests**

Run: `go test ./internal/...`

Expected: PASS.

- [ ] **Step 2: Restart the local backend and verify the real lyrics endpoint**

Run a local authenticated/public request to `GET /api/music/songs/1340006512/lyrics` and assert a nonempty LRC payload without printing lyric or credential contents.

- [ ] **Step 3: Capture desktop and mobile screenshots**

Use Playwright against `http://localhost:5173`, start playback, and verify that `[data-home-music-lyrics]` is visible at `1440x900` and `375x812`, with no overflow or overlap.
