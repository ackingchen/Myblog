package handlers

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"

	"buchuo/server/internal/config"
	"buchuo/server/internal/middleware"
	"buchuo/server/internal/models"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func TestMusicPlaylistUsesPersistedSelection(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db := dryRunHandlerDatabase(t)
	if err := db.Callback().Query().After("gorm:query").Register("test:populate-music-playlist-setting", func(tx *gorm.DB) {
		setting, ok := tx.Statement.Dest.(*models.Setting)
		if !ok {
			return
		}
		*setting = models.Setting{Key: "music_playlist_id", Value: "222222"}
	}); err != nil {
		t.Fatalf("register playlist setting query: %v", err)
	}

	var requestedIDs []string
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		requestedIDs = append(requestedIDs, r.URL.Query().Get("id"))
		switch r.URL.Path {
		case "/playlist/detail":
			_, _ = w.Write([]byte(`{"code":200,"playlist":{"name":"后台选择的歌单","trackCount":1}}`))
		case "/playlist/track/all":
			_, _ = w.Write([]byte(`{"code":200,"songs":[{"id":2001,"name":"切换成功","ar":[],"al":{},"dt":120000}]}`))
		default:
			t.Fatalf("unexpected upstream path %q", r.URL.Path)
		}
	}))
	defer upstream.Close()

	h := New(&config.Config{NCMAPIBaseURL: upstream.URL, NCMPlaylistID: "111111"})
	h.DB = db
	h.musicClient = upstream.Client()
	recorder := performHandlerRequest(t, http.MethodGet, "/api/music/playlist", "", nil, nil, h.MusicPlaylist)

	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200; body=%s", recorder.Code, recorder.Body.String())
	}
	var payload musicPlaylist
	if err := json.NewDecoder(recorder.Body).Decode(&payload); err != nil {
		t.Fatalf("decode playlist: %v", err)
	}
	if payload.ID != "222222" || payload.Name != "后台选择的歌单" {
		t.Fatalf("playlist = %#v, want persisted selection", payload)
	}
	for _, id := range requestedIDs {
		if id != "222222" {
			t.Fatalf("upstream playlist id = %q, want persisted id", id)
		}
	}
}

func TestUpdateSettingsValidatesAndInstallsMusicPlaylist(t *testing.T) {
	gin.SetMode(gin.TestMode)
	var upstreamCalls atomic.Int32
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		upstreamCalls.Add(1)
		if r.URL.Query().Get("id") != "333333" {
			t.Fatalf("upstream playlist id = %q", r.URL.Query().Get("id"))
		}
		switch r.URL.Path {
		case "/playlist/detail":
			_, _ = w.Write([]byte(`{"code":200,"playlist":{"name":"新的公开歌单","trackCount":1}}`))
		case "/playlist/track/all":
			_, _ = w.Write([]byte(`{"code":200,"songs":[{"id":3001,"name":"新歌","ar":[],"al":{},"dt":90000}]}`))
		default:
			t.Fatalf("unexpected upstream path %q", r.URL.Path)
		}
	}))
	defer upstream.Close()

	db := transactionalHandlerTestDatabase(t)
	saved := map[string]string{}
	if err := db.Callback().Update().Before("gorm:update").Register("test:collect-music-playlist-setting", func(tx *gorm.DB) {
		setting, ok := tx.Statement.Dest.(*models.Setting)
		if ok {
			saved[setting.Key] = setting.Value
		}
	}); err != nil {
		t.Fatalf("register playlist setting collector: %v", err)
	}

	h := New(&config.Config{NCMAPIBaseURL: upstream.URL, NCMPlaylistID: "111111"})
	h.DB = db
	h.musicClient = upstream.Client()
	recorder := performHandlerRequest(t, http.MethodPut, "/api/admin/settings",
		`{"music_playlist_id":"333333"}`, nil, nil, h.UpdateSettings)

	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200; body=%s", recorder.Code, recorder.Body.String())
	}
	if saved["music_playlist_id"] != "333333" {
		t.Fatalf("saved playlist id = %q, want 333333", saved["music_playlist_id"])
	}
	if upstreamCalls.Load() != 2 {
		t.Fatalf("upstream calls = %d, want detail and tracks", upstreamCalls.Load())
	}
	if h.musicPlaylistCache.Value.ID != "333333" || h.musicPlaylistCache.Value.Name != "新的公开歌单" {
		t.Fatalf("installed playlist cache = %#v", h.musicPlaylistCache.Value)
	}
}

func TestMusicPlaylistNormalizesAndCachesFixedPlaylist(t *testing.T) {
	gin.SetMode(gin.TestMode)
	var detailCalls atomic.Int32
	var trackCalls atomic.Int32
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("id") != "18144070114" {
			t.Fatalf("upstream playlist id = %q", r.URL.Query().Get("id"))
		}
		switch r.URL.Path {
		case "/playlist/detail":
			detailCalls.Add(1)
			_, _ = w.Write([]byte(`{"code":200,"playlist":{"name":"八月夜航","coverImgUrl":"https://img.example.com/playlist.jpg","trackCount":2}}`))
		case "/playlist/track/all":
			trackCalls.Add(1)
			if r.URL.Query().Get("limit") != "30" {
				t.Fatalf("track limit = %q", r.URL.Query().Get("limit"))
			}
			_, _ = w.Write([]byte(`{"code":200,"songs":[{"id":1001,"name":"海风","ar":[{"name":"青空"},{"name":"夏日"}],"al":{"name":"八月","picUrl":"https://img.example.com/track.jpg"},"dt":183000}]}`))
		default:
			t.Fatalf("unexpected upstream path %q", r.URL.Path)
		}
	}))
	defer upstream.Close()

	h := New(&config.Config{
		NCMAPIBaseURL: upstream.URL,
		NCMPlaylistID: "18144070114",
	})
	h.musicClient = upstream.Client()
	router := gin.New()
	router.GET("/api/music/playlist", h.MusicPlaylist)

	for i := 0; i < 2; i++ {
		recorder := httptest.NewRecorder()
		router.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/api/music/playlist", nil))
		if recorder.Code != http.StatusOK {
			t.Fatalf("request %d status = %d, body = %s", i+1, recorder.Code, recorder.Body.String())
		}

		var payload struct {
			ID         string `json:"id"`
			Name       string `json:"name"`
			Cover      string `json:"cover"`
			TrackCount int    `json:"trackCount"`
			Tracks     []struct {
				ID       string `json:"id"`
				Title    string `json:"title"`
				Artist   string `json:"artist"`
				Album    string `json:"album"`
				Cover    string `json:"cover"`
				Duration int    `json:"duration"`
			} `json:"tracks"`
		}
		if err := json.NewDecoder(recorder.Body).Decode(&payload); err != nil {
			t.Fatalf("decode payload: %v", err)
		}
		if payload.ID != "18144070114" || payload.Name != "八月夜航" || payload.Cover != "https://img.example.com/playlist.jpg" || payload.TrackCount != 2 {
			t.Fatalf("unexpected playlist payload: %#v", payload)
		}
		if len(payload.Tracks) != 1 {
			t.Fatalf("track count = %d, want 1", len(payload.Tracks))
		}
		track := payload.Tracks[0]
		if track.ID != "1001" || track.Title != "海风" || track.Artist != "青空 / 夏日" || track.Album != "八月" || track.Cover != "https://img.example.com/track.jpg" || track.Duration != 183 {
			t.Fatalf("unexpected normalized track: %#v", track)
		}
	}

	if detailCalls.Load() != 1 || trackCalls.Load() != 1 {
		t.Fatalf("playlist cache calls detail=%d tracks=%d, want 1 each", detailCalls.Load(), trackCalls.Load())
	}
}

func TestMusicSourceRejectsSongsOutsideTheFixedPlaylist(t *testing.T) {
	gin.SetMode(gin.TestMode)
	var sourceCalls atomic.Int32
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/playlist/detail":
			_, _ = w.Write([]byte(`{"code":200,"playlist":{"name":"固定歌单","trackCount":1}}`))
		case "/playlist/track/all":
			_, _ = w.Write([]byte(`{"code":200,"songs":[{"id":1001,"name":"允许播放","ar":[],"al":{},"dt":120000}]}`))
		case "/song/url/v1":
			sourceCalls.Add(1)
			_, _ = w.Write([]byte(`{"code":200,"data":[{"id":9999,"url":"https://media.example.com/unexpected.mp3"}]}`))
		default:
			t.Fatalf("unexpected upstream path %q", r.URL.Path)
		}
	}))
	defer upstream.Close()

	h := New(&config.Config{NCMAPIBaseURL: upstream.URL, NCMPlaylistID: "18144070114"})
	h.musicClient = upstream.Client()
	router := gin.New()
	router.GET("/api/music/playlist", h.MusicPlaylist)
	router.GET("/api/music/songs/:id/url", h.MusicSource)

	playlist := httptest.NewRecorder()
	router.ServeHTTP(playlist, httptest.NewRequest(http.MethodGet, "/api/music/playlist", nil))
	if playlist.Code != http.StatusOK {
		t.Fatalf("prepare playlist status = %d, body = %s", playlist.Code, playlist.Body.String())
	}

	for _, path := range []string{"/api/music/songs/not-a-number/url", "/api/music/songs/9999/url"} {
		recorder := httptest.NewRecorder()
		router.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, path, nil))
		if recorder.Code != http.StatusBadRequest && recorder.Code != http.StatusNotFound {
			t.Fatalf("%s status = %d, body = %s", path, recorder.Code, recorder.Body.String())
		}
	}
	if sourceCalls.Load() != 0 {
		t.Fatalf("source upstream calls = %d, want 0", sourceCalls.Load())
	}
}

func TestMusicSourceReturnsAndCachesAudioURL(t *testing.T) {
	gin.SetMode(gin.TestMode)
	var sourceCalls atomic.Int32
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/playlist/detail":
			_, _ = w.Write([]byte(`{"code":200,"playlist":{"name":"固定歌单","trackCount":1}}`))
		case "/playlist/track/all":
			_, _ = w.Write([]byte(`{"code":200,"songs":[{"id":1001,"name":"允许播放","ar":[],"al":{},"dt":120000}]}`))
		case "/song/url/v1":
			sourceCalls.Add(1)
			query, err := url.ParseQuery(r.URL.RawQuery)
			if err != nil {
				t.Fatalf("parse query: %v", err)
			}
			if query.Get("id") != "1001" || query.Get("level") != "exhigh" {
				t.Fatalf("unexpected source query: %s", r.URL.RawQuery)
			}
			_, _ = w.Write([]byte(`{"code":200,"data":[{"id":1001,"url":"http://media.example.com/1001.mp3"}]}`))
		default:
			t.Fatalf("unexpected upstream path %q", r.URL.Path)
		}
	}))
	defer upstream.Close()

	h := New(&config.Config{NCMAPIBaseURL: upstream.URL, NCMPlaylistID: "18144070114"})
	h.musicClient = upstream.Client()
	router := gin.New()
	router.GET("/api/music/playlist", h.MusicPlaylist)
	router.GET("/api/music/songs/:id/url", h.MusicSource)

	playlist := httptest.NewRecorder()
	router.ServeHTTP(playlist, httptest.NewRequest(http.MethodGet, "/api/music/playlist", nil))
	if playlist.Code != http.StatusOK {
		t.Fatalf("prepare playlist status = %d, body = %s", playlist.Code, playlist.Body.String())
	}

	for i := 0; i < 2; i++ {
		recorder := httptest.NewRecorder()
		router.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/api/music/songs/1001/url", nil))
		if recorder.Code != http.StatusOK {
			t.Fatalf("request %d status = %d, body = %s", i+1, recorder.Code, recorder.Body.String())
		}
		var payload struct {
			URL string `json:"url"`
		}
		if err := json.NewDecoder(recorder.Body).Decode(&payload); err != nil {
			t.Fatalf("decode source response: %v", err)
		}
		if payload.URL != "https://media.example.com/1001.mp3" {
			t.Fatalf("source URL = %q", payload.URL)
		}
	}
	if sourceCalls.Load() != 1 {
		t.Fatalf("source cache calls = %d, want 1", sourceCalls.Load())
	}
}

func TestMusicLyricsReturnsCachedLRCForFixedPlaylist(t *testing.T) {
	gin.SetMode(gin.TestMode)
	var lyricCalls atomic.Int32

	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/playlist/detail":
			_, _ = w.Write([]byte(`{"code":200,"playlist":{"name":"固定歌单","trackCount":1}}`))
		case "/playlist/track/all":
			_, _ = w.Write([]byte(`{"code":200,"songs":[{"id":1001,"name":"允许播放","ar":[],"al":{},"dt":120000}]}`))
		case "/lyric/new":
			lyricCalls.Add(1)
			if r.URL.Query().Get("id") != "1001" {
				t.Fatalf("lyric id = %q", r.URL.Query().Get("id"))
			}
			_, _ = w.Write([]byte(`{"code":200,"lrc":{"lyric":"[00:01.00]第一句\n[00:02.50]第二句"}}`))
		default:
			t.Fatalf("unexpected upstream path %q", r.URL.Path)
		}
	}))
	defer upstream.Close()

	h := New(&config.Config{NCMAPIBaseURL: upstream.URL, NCMPlaylistID: "18144070114"})
	h.musicClient = upstream.Client()
	router := gin.New()
	router.GET("/api/music/songs/:id/lyrics", h.MusicLyrics)

	for i := 0; i < 2; i++ {
		recorder := httptest.NewRecorder()
		router.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/api/music/songs/1001/lyrics", nil))
		if recorder.Code != http.StatusOK {
			t.Fatalf("request %d status = %d, body = %s", i+1, recorder.Code, recorder.Body.String())
		}
		var payload struct {
			Lyrics string `json:"lyrics"`
		}
		if err := json.NewDecoder(recorder.Body).Decode(&payload); err != nil {
			t.Fatalf("decode lyrics response: %v", err)
		}
		if payload.Lyrics != "[00:01.00]第一句\n[00:02.50]第二句" {
			t.Fatalf("lyrics = %q", payload.Lyrics)
		}
	}
	if lyricCalls.Load() != 1 {
		t.Fatalf("lyric calls = %d, want 1", lyricCalls.Load())
	}

	outside := httptest.NewRecorder()
	router.ServeHTTP(outside, httptest.NewRequest(http.MethodGet, "/api/music/songs/1002/lyrics", nil))
	if outside.Code != http.StatusNotFound {
		t.Fatalf("outside playlist status = %d, body = %s", outside.Code, outside.Body.String())
	}
}

func TestMusicPlaylistMapsUpstreamFailureToGenericError(t *testing.T) {
	gin.SetMode(gin.TestMode)
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Error(w, "upstream diagnostic should not leak", http.StatusInternalServerError)
	}))
	defer upstream.Close()

	h := New(&config.Config{NCMAPIBaseURL: upstream.URL, NCMPlaylistID: "18144070114"})
	h.musicClient = upstream.Client()
	router := gin.New()
	router.GET("/api/music/playlist", h.MusicPlaylist)

	recorder := httptest.NewRecorder()
	router.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/api/music/playlist", nil))
	if recorder.Code != http.StatusBadGateway {
		t.Fatalf("status = %d, body = %s", recorder.Code, recorder.Body.String())
	}
	if recorder.Body.String() != "{\"error\":\"音乐服务暂时不可用\"}" {
		t.Fatalf("unexpected error response %q", recorder.Body.String())
	}
}

func TestMusicAccountQRLoginKeepsVIPCookieServerSide(t *testing.T) {
	gin.SetMode(gin.TestMode)
	const sessionCookie = "MUSIC_U=vip-session-token;__csrf=csrf-token"
	type sourceRequest struct {
		Method       string
		HeaderCookie string
		CacheBypass  string
		Query        url.Values
		Body         map[string]string
	}
	var sourceRequests []sourceRequest

	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/login/qr/key":
			if r.Header.Get("Cookie") != "" {
				t.Fatalf("QR key request unexpectedly carried a cookie")
			}
			_, _ = w.Write([]byte(`{"code":200,"data":{"unikey":"qr-key"}}`))
		case "/login/qr/create":
			if r.URL.Query().Get("key") != "qr-key" || r.URL.Query().Get("qrimg") != "true" {
				t.Fatalf("unexpected QR create query %q", r.URL.RawQuery)
			}
			_, _ = w.Write([]byte(`{"code":200,"data":{"qrimg":"data:image/png;base64,cXI="}}`))
		case "/login/qr/check":
			if r.URL.Query().Get("key") != "qr-key" {
				t.Fatalf("unexpected QR check query %q", r.URL.RawQuery)
			}
			_, _ = w.Write([]byte(`{"code":803,"cookie":"MUSIC_U=vip-session-token;__csrf=csrf-token"}`))
		case "/playlist/detail":
			_, _ = w.Write([]byte(`{"code":200,"playlist":{"name":"固定歌单","trackCount":1}}`))
		case "/playlist/track/all":
			_, _ = w.Write([]byte(`{"code":200,"songs":[{"id":1001,"name":"允许播放","ar":[],"al":{},"dt":120000}]}`))
		case "/song/url/v1":
			var body map[string]string
			if r.Method == http.MethodPost {
				if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
					t.Fatalf("decode source request body: %v", err)
				}
			}
			sourceRequests = append(sourceRequests, sourceRequest{
				Method:       r.Method,
				HeaderCookie: r.Header.Get("Cookie"),
				CacheBypass:  r.Header.Get("X-Apicache-Bypass"),
				Query:        r.URL.Query(),
				Body:         body,
			})
			_, _ = w.Write([]byte(`{"code":200,"data":[{"id":1001,"url":"https://media.example.com/1001.mp3"}]}`))
		default:
			t.Fatalf("unexpected upstream path %q", r.URL.Path)
		}
	}))
	defer upstream.Close()

	sessionFile := filepath.Join(t.TempDir(), "ncm-session.json")
	cfg := &config.Config{
		NCMAPIBaseURL:  upstream.URL,
		NCMPlaylistID:  "18144070114",
		NCMSessionFile: sessionFile,
		JWTSecret:      []byte("test-jwt-secret-for-music-session"),
	}
	h := New(cfg)
	h.musicClient = upstream.Client()
	router := gin.New()
	router.POST("/api/admin/music/session/qr", h.MusicLoginQR)
	router.GET("/api/admin/music/session/qr", h.MusicLoginQRStatus)
	router.GET("/api/admin/music/session", h.MusicSession)
	router.GET("/api/music/songs/:id/url", h.MusicSource)
	router.GET("/api/admin-preview/music/songs/:id/url", func(c *gin.Context) {
		c.Set(middleware.CtxUserID, uint(1))
		h.MusicSource(c)
	})

	start := httptest.NewRecorder()
	router.ServeHTTP(start, httptest.NewRequest(http.MethodPost, "/api/admin/music/session/qr", nil))
	if start.Code != http.StatusOK {
		t.Fatalf("QR start status = %d, body = %s", start.Code, start.Body.String())
	}
	if strings.Contains(start.Body.String(), "MUSIC_U=") {
		t.Fatalf("QR start response exposed a music session cookie: %s", start.Body.String())
	}
	var startPayload struct {
		QRImage string `json:"qrImage"`
	}
	if err := json.NewDecoder(start.Body).Decode(&startPayload); err != nil {
		t.Fatalf("decode QR start response: %v", err)
	}
	if startPayload.QRImage != "data:image/png;base64,cXI=" {
		t.Fatalf("QR image = %q", startPayload.QRImage)
	}

	check := httptest.NewRecorder()
	router.ServeHTTP(check, httptest.NewRequest(http.MethodGet, "/api/admin/music/session/qr", nil))
	if check.Code != http.StatusOK {
		t.Fatalf("QR check status = %d, body = %s", check.Code, check.Body.String())
	}
	if strings.Contains(check.Body.String(), "MUSIC_U=") {
		t.Fatalf("QR check response exposed a music session cookie: %s", check.Body.String())
	}
	var checkPayload struct {
		State     string `json:"state"`
		Connected bool   `json:"connected"`
	}
	if err := json.NewDecoder(check.Body).Decode(&checkPayload); err != nil {
		t.Fatalf("decode QR check response: %v", err)
	}
	if checkPayload.State != "authorized" || !checkPayload.Connected {
		t.Fatalf("unexpected QR check payload: %#v", checkPayload)
	}

	stored, err := os.ReadFile(sessionFile)
	if err != nil {
		t.Fatalf("read stored music session: %v", err)
	}
	if strings.Contains(string(stored), sessionCookie) || strings.Contains(string(stored), "MUSIC_U=") {
		t.Fatalf("stored music session contains raw cookie: %s", stored)
	}

	anonymous := httptest.NewRecorder()
	router.ServeHTTP(anonymous, httptest.NewRequest(http.MethodGet, "/api/music/songs/1001/url", nil))
	if anonymous.Code != http.StatusOK {
		t.Fatalf("anonymous source status = %d, body = %s", anonymous.Code, anonymous.Body.String())
	}

	admin := httptest.NewRecorder()
	router.ServeHTTP(admin, httptest.NewRequest(http.MethodGet, "/api/admin-preview/music/songs/1001/url", nil))
	if admin.Code != http.StatusOK {
		t.Fatalf("admin source status = %d, body = %s", admin.Code, admin.Body.String())
	}
	if len(sourceRequests) != 2 {
		t.Fatalf("source calls = %d, want 2", len(sourceRequests))
	}
	if sourceRequests[0].Method != http.MethodGet {
		t.Fatalf("anonymous source method = %s, want GET", sourceRequests[0].Method)
	}
	if sourceRequests[0].HeaderCookie != "" || len(sourceRequests[0].Body) != 0 {
		t.Fatalf("anonymous source forwarded a music session: %#v", sourceRequests[0])
	}
	if sourceRequests[1].Method != http.MethodPost {
		t.Fatalf("account source method = %s, want POST", sourceRequests[1].Method)
	}
	if sourceRequests[1].HeaderCookie != "" {
		t.Fatalf("account source unexpectedly used a Cookie header: %q", sourceRequests[1].HeaderCookie)
	}
	if sourceRequests[1].CacheBypass != "true" {
		t.Fatalf("account source cache bypass = %q, want true", sourceRequests[1].CacheBypass)
	}
	if sourceRequests[1].Query.Get("id") != "1001" || sourceRequests[1].Query.Get("level") != "exhigh" {
		t.Fatalf("account source query = %q", sourceRequests[1].Query.Encode())
	}
	if sourceRequests[1].Body["cookie"] != sessionCookie {
		t.Fatalf("account source cookie body = %q, want saved session", sourceRequests[1].Body["cookie"])
	}

	reloaded := New(cfg)
	reloadedRouter := gin.New()
	reloadedRouter.GET("/api/admin/music/session", reloaded.MusicSession)
	reloadedStatus := httptest.NewRecorder()
	reloadedRouter.ServeHTTP(reloadedStatus, httptest.NewRequest(http.MethodGet, "/api/admin/music/session", nil))
	if reloadedStatus.Code != http.StatusOK || !strings.Contains(reloadedStatus.Body.String(), `"connected":true`) {
		t.Fatalf("reloaded music session = status %d, body = %s", reloadedStatus.Code, reloadedStatus.Body.String())
	}
}
