package handlers

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"buchuo/server/internal/middleware"
	"buchuo/server/internal/models"

	"github.com/gin-gonic/gin"
)

const (
	musicCacheTTL           = 5 * time.Minute
	musicPlaylistSettingKey = "music_playlist_id"
)

var (
	errMusicUpstream = errors.New("music upstream unavailable")
	errNoMusicURL    = errors.New("music source unavailable")
)

type musicTrack struct {
	ID       string `json:"id"`
	Title    string `json:"title"`
	Artist   string `json:"artist"`
	Album    string `json:"album"`
	Cover    string `json:"cover"`
	Duration int    `json:"duration"`
}

type musicPlaylist struct {
	ID         string       `json:"id"`
	Name       string       `json:"name"`
	Cover      string       `json:"cover"`
	TrackCount int          `json:"trackCount"`
	Tracks     []musicTrack `json:"tracks"`
}

type musicPlaylistCache struct {
	Value     musicPlaylist
	ExpiresAt time.Time
}

type musicSourceCache struct {
	URL       string
	ExpiresAt time.Time
}

type musicLyric struct {
	Lyrics string `json:"lyrics"`
}

type musicLyricCache struct {
	Value     musicLyric
	ExpiresAt time.Time
}

type ncmPlaylistDetailResponse struct {
	Code     int `json:"code"`
	Playlist struct {
		Name        string `json:"name"`
		CoverImgURL string `json:"coverImgUrl"`
		TrackCount  int    `json:"trackCount"`
	} `json:"playlist"`
}

type ncmTracksResponse struct {
	Code  int `json:"code"`
	Songs []struct {
		ID       int64  `json:"id"`
		Name     string `json:"name"`
		Duration int64  `json:"dt"`
		Artists  []struct {
			Name string `json:"name"`
		} `json:"ar"`
		Album struct {
			Name   string `json:"name"`
			PicURL string `json:"picUrl"`
		} `json:"al"`
	} `json:"songs"`
}

type ncmSourceResponse struct {
	Code int `json:"code"`
	Data []struct {
		ID  int64  `json:"id"`
		URL string `json:"url"`
	} `json:"data"`
}

type ncmLyricsResponse struct {
	Code int `json:"code"`
	LRC  struct {
		Lyric string `json:"lyric"`
	} `json:"lrc"`
}

// MusicPlaylist GET /api/music/playlist returns only the configured public playlist.
func (h *Handler) MusicPlaylist(c *gin.Context) {
	playlist, err := h.loadMusicPlaylist(c.Request.Context())
	if err != nil {
		fail(c, http.StatusBadGateway, "音乐服务暂时不可用")
		return
	}
	ok(c, playlist)
}

// MusicSource GET /api/music/songs/:id/url resolves an audio URL for a current-playlist song.
func (h *Handler) MusicSource(c *gin.Context) {
	trackID, valid := musicID(c.Param("id"))
	if !valid {
		fail(c, http.StatusBadRequest, "歌曲参数不正确")
		return
	}

	playlist, err := h.loadMusicPlaylist(c.Request.Context())
	if err != nil {
		fail(c, http.StatusBadGateway, "音乐服务暂时不可用")
		return
	}
	if !playlistContains(playlist, trackID) {
		fail(c, http.StatusNotFound, "该歌曲不在当前公开歌单中")
		return
	}

	sessionCookie := ""
	if middleware.IsLoggedIn(c) {
		sessionCookie = h.musicSessionCookie()
	}
	sourceURL, err := h.loadMusicSource(c.Request.Context(), trackID, sessionCookie)
	if errors.Is(err, errNoMusicURL) {
		fail(c, http.StatusNotFound, "这首歌暂时无法播放")
		return
	}
	if err != nil {
		fail(c, http.StatusBadGateway, "音乐服务暂时不可用")
		return
	}
	ok(c, gin.H{"url": sourceURL})
}

// MusicLyrics GET /api/music/songs/:id/lyrics returns LRC only for a current-playlist song.
func (h *Handler) MusicLyrics(c *gin.Context) {
	trackID, valid := musicID(c.Param("id"))
	if !valid {
		fail(c, http.StatusBadRequest, "歌曲参数不正确")
		return
	}

	playlist, err := h.loadMusicPlaylist(c.Request.Context())
	if err != nil {
		fail(c, http.StatusBadGateway, "音乐服务暂时不可用")
		return
	}
	if !playlistContains(playlist, trackID) {
		fail(c, http.StatusNotFound, "该歌曲不在当前公开歌单中")
		return
	}

	lyrics, err := h.loadMusicLyrics(c.Request.Context(), trackID)
	if err != nil {
		fail(c, http.StatusBadGateway, "歌词服务暂时不可用")
		return
	}
	ok(c, lyrics)
}

func musicID(raw string) (string, bool) {
	value := strings.TrimSpace(raw)
	if value == "" {
		return "", false
	}
	for _, r := range value {
		if r < '0' || r > '9' {
			return "", false
		}
	}
	if _, err := strconv.ParseInt(value, 10, 64); err != nil {
		return "", false
	}
	return value, true
}

func playlistContains(playlist musicPlaylist, trackID string) bool {
	for _, track := range playlist.Tracks {
		if track.ID == trackID {
			return true
		}
	}
	return false
}

func (h *Handler) loadMusicPlaylist(ctx context.Context) (musicPlaylist, error) {
	h.musicMu.Lock()
	defer h.musicMu.Unlock()

	if h.musicPlaylistCache.ExpiresAt.After(time.Now()) {
		return h.musicPlaylistCache.Value, nil
	}
	playlistID := h.activeMusicPlaylistID()
	playlist, err := h.fetchMusicPlaylist(ctx, playlistID)
	if err != nil {
		return musicPlaylist{}, err
	}
	h.musicPlaylistCache = musicPlaylistCache{
		Value:     playlist,
		ExpiresAt: time.Now().Add(musicCacheTTL),
	}
	return playlist, nil
}

func (h *Handler) activeMusicPlaylistID() string {
	if h.DB != nil {
		var setting models.Setting
		_ = h.DB.First(&setting, "`key` = ?", musicPlaylistSettingKey).Error
		if playlistID, valid := musicID(setting.Value); valid {
			return playlistID
		}
	}
	if h.Cfg == nil {
		return ""
	}
	playlistID, _ := musicID(h.Cfg.NCMPlaylistID)
	return playlistID
}

func (h *Handler) fetchMusicPlaylist(ctx context.Context, playlistID string) (musicPlaylist, error) {
	if h.Cfg == nil || h.Cfg.NCMAPIBaseURL == "" || playlistID == "" {
		return musicPlaylist{}, errMusicUpstream
	}

	query := url.Values{"id": {playlistID}}
	var detail ncmPlaylistDetailResponse
	if err := h.ncmGet(ctx, "/playlist/detail", query, &detail); err != nil || !ncmOK(detail.Code) {
		return musicPlaylist{}, errMusicUpstream
	}

	trackQuery := url.Values{"id": {playlistID}, "limit": {"30"}}
	var tracksResponse ncmTracksResponse
	if err := h.ncmGet(ctx, "/playlist/track/all", trackQuery, &tracksResponse); err != nil || !ncmOK(tracksResponse.Code) {
		return musicPlaylist{}, errMusicUpstream
	}

	playlist := musicPlaylist{
		ID:         playlistID,
		Name:       strings.TrimSpace(detail.Playlist.Name),
		Cover:      strings.TrimSpace(detail.Playlist.CoverImgURL),
		TrackCount: detail.Playlist.TrackCount,
		Tracks:     make([]musicTrack, 0, len(tracksResponse.Songs)),
	}
	if playlist.Name == "" {
		playlist.Name = "公开歌单"
	}
	for _, song := range tracksResponse.Songs {
		if song.ID <= 0 || strings.TrimSpace(song.Name) == "" {
			continue
		}
		cover := strings.TrimSpace(song.Album.PicURL)
		if cover == "" {
			cover = playlist.Cover
		}
		playlist.Tracks = append(playlist.Tracks, musicTrack{
			ID:       strconv.FormatInt(song.ID, 10),
			Title:    strings.TrimSpace(song.Name),
			Artist:   musicArtist(song.Artists),
			Album:    strings.TrimSpace(song.Album.Name),
			Cover:    cover,
			Duration: int(song.Duration / 1000),
		})
	}
	if playlist.TrackCount <= 0 {
		playlist.TrackCount = len(playlist.Tracks)
	}
	return playlist, nil
}

func (h *Handler) installMusicPlaylist(playlist musicPlaylist) {
	h.musicMu.Lock()
	defer h.musicMu.Unlock()
	h.musicPlaylistCache = musicPlaylistCache{
		Value:     playlist,
		ExpiresAt: time.Now().Add(musicCacheTTL),
	}
	h.musicSourceCache = make(map[string]musicSourceCache)
	h.musicLyricsCache = make(map[string]musicLyricCache)
}

func musicArtist(artists []struct {
	Name string `json:"name"`
}) string {
	names := make([]string, 0, len(artists))
	for _, artist := range artists {
		if name := strings.TrimSpace(artist.Name); name != "" {
			names = append(names, name)
		}
	}
	return strings.Join(names, " / ")
}

func (h *Handler) loadMusicSource(ctx context.Context, trackID, sessionCookie string) (string, error) {
	h.musicMu.Lock()
	defer h.musicMu.Unlock()

	useAccountSession := sessionCookie != "" && h.ncmAccountSessionAllowed()
	cacheKey := trackID
	if useAccountSession {
		cacheKey = "account:" + trackID
	}
	if cached, ok := h.musicSourceCache[cacheKey]; ok && cached.ExpiresAt.After(time.Now()) {
		return cached.URL, nil
	}

	var source ncmSourceResponse
	query := url.Values{"id": {trackID}, "level": {"exhigh"}}
	var err error
	if useAccountSession {
		err = h.ncmRequest(ctx, "/song/url/v1", query, &source, sessionCookie)
	} else {
		err = h.ncmGet(ctx, "/song/url/v1", query, &source)
	}
	if err != nil || !ncmOK(source.Code) {
		return "", errMusicUpstream
	}
	for _, item := range source.Data {
		if strconv.FormatInt(item.ID, 10) != trackID {
			continue
		}
		if sourceURL := secureMusicURL(item.URL); sourceURL != "" {
			h.musicSourceCache[cacheKey] = musicSourceCache{
				URL:       sourceURL,
				ExpiresAt: time.Now().Add(musicCacheTTL),
			}
			return sourceURL, nil
		}
	}
	return "", errNoMusicURL
}

func (h *Handler) loadMusicLyrics(ctx context.Context, trackID string) (musicLyric, error) {
	h.musicMu.Lock()
	defer h.musicMu.Unlock()

	if cached, ok := h.musicLyricsCache[trackID]; ok && cached.ExpiresAt.After(time.Now()) {
		return cached.Value, nil
	}

	var response ncmLyricsResponse
	query := url.Values{"id": {trackID}}
	if err := h.ncmGet(ctx, "/lyric/new", query, &response); err != nil || !ncmOK(response.Code) {
		return musicLyric{}, errMusicUpstream
	}
	lyrics := musicLyric{Lyrics: strings.TrimSpace(response.LRC.Lyric)}
	h.musicLyricsCache[trackID] = musicLyricCache{
		Value:     lyrics,
		ExpiresAt: time.Now().Add(musicCacheTTL),
	}
	return lyrics, nil
}

func secureMusicURL(raw string) string {
	parsed, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || parsed.Host == "" || (parsed.Scheme != "http" && parsed.Scheme != "https") {
		return ""
	}
	if parsed.Scheme == "http" {
		parsed.Scheme = "https"
	}
	return parsed.String()
}

func ncmOK(code int) bool {
	return code == 0 || code == http.StatusOK
}

func (h *Handler) ncmGet(ctx context.Context, endpointPath string, query url.Values, target any) error {
	return h.ncmRequest(ctx, endpointPath, query, target, "")
}

func (h *Handler) ncmRequest(ctx context.Context, endpointPath string, query url.Values, target any, cookie string) error {
	if h.Cfg == nil {
		return errMusicUpstream
	}
	base, err := url.Parse(h.Cfg.NCMAPIBaseURL)
	if err != nil || base.Host == "" || (base.Scheme != "http" && base.Scheme != "https") {
		return errMusicUpstream
	}
	base.Path = strings.TrimRight(base.Path, "/") + endpointPath
	base.RawQuery = query.Encode()
	base.Fragment = ""

	method := http.MethodGet
	var body io.Reader
	if cookie != "" {
		normalized, ok := normalizeMusicCookie(cookie)
		if !ok {
			return errMusicUpstream
		}
		payload, err := json.Marshal(map[string]string{"cookie": normalized})
		if err != nil {
			return errMusicUpstream
		}
		method = http.MethodPost
		body = bytes.NewReader(payload)
	}

	req, err := http.NewRequestWithContext(ctx, method, base.String(), body)
	if err != nil {
		return errMusicUpstream
	}
	if cookie != "" {
		// api-enhanced parses QR login cookies reliably from a JSON body, not a Cookie header.
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Apicache-Bypass", "true")
	}
	client := h.musicClient
	if client == nil {
		client = &http.Client{Timeout: 10 * time.Second}
	}
	response, err := client.Do(req)
	if err != nil {
		return errMusicUpstream
	}
	defer response.Body.Close()
	if response.StatusCode < http.StatusOK || response.StatusCode >= http.StatusMultipleChoices {
		return errMusicUpstream
	}
	if err := json.NewDecoder(response.Body).Decode(target); err != nil {
		return errMusicUpstream
	}
	return nil
}
