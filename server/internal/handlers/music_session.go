package handlers

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

const musicLoginTTL = 5 * time.Minute

type musicSession struct {
	Cookie string `json:"cookie"`
}

type storedMusicSession struct {
	Version    int    `json:"version"`
	Nonce      string `json:"nonce"`
	Ciphertext string `json:"ciphertext"`
}

type ncmQRKeyResponse struct {
	Code int `json:"code"`
	Data struct {
		Unikey string `json:"unikey"`
	} `json:"data"`
}

type ncmQRImageResponse struct {
	Code int `json:"code"`
	Data struct {
		Image string `json:"qrimg"`
	} `json:"data"`
}

type ncmQRCheckResponse struct {
	Code   int    `json:"code"`
	Cookie string `json:"cookie"`
}

// MusicSession GET /api/admin/music/session reports only whether a local account session exists.
func (h *Handler) MusicSession(c *gin.Context) {
	ok(c, gin.H{"connected": h.hasMusicSession()})
}

// MusicLoginQR POST /api/admin/music/session/qr creates a QR code without exposing the upstream login key.
func (h *Handler) MusicLoginQR(c *gin.Context) {
	if !h.ncmAccountSessionAllowed() {
		fail(c, http.StatusServiceUnavailable, "网易云会员授权仅支持本机音乐服务")
		return
	}

	h.musicLoginMu.Lock()
	defer h.musicLoginMu.Unlock()

	timestamp := strconvTimestamp()
	var key ncmQRKeyResponse
	if err := h.ncmGet(c.Request.Context(), "/login/qr/key", url.Values{"timestamp": {timestamp}}, &key); err != nil || !ncmOK(key.Code) || strings.TrimSpace(key.Data.Unikey) == "" {
		fail(c, http.StatusBadGateway, "暂时无法生成网易云登录二维码")
		return
	}

	var image ncmQRImageResponse
	query := url.Values{"key": {key.Data.Unikey}, "qrimg": {"true"}, "timestamp": {timestamp}}
	if err := h.ncmGet(c.Request.Context(), "/login/qr/create", query, &image); err != nil || !ncmOK(image.Code) || !validMusicQRImage(image.Data.Image) {
		fail(c, http.StatusBadGateway, "暂时无法生成网易云登录二维码")
		return
	}

	h.musicLoginKey = key.Data.Unikey
	h.musicLoginExpires = time.Now().Add(musicLoginTTL)
	ok(c, gin.H{"qrImage": image.Data.Image})
}

// MusicLoginQRStatus GET /api/admin/music/session/qr checks the active QR code and saves a successful session locally.
func (h *Handler) MusicLoginQRStatus(c *gin.Context) {
	if !h.ncmAccountSessionAllowed() {
		fail(c, http.StatusServiceUnavailable, "网易云会员授权仅支持本机音乐服务")
		return
	}

	h.musicLoginMu.Lock()
	defer h.musicLoginMu.Unlock()

	if h.musicLoginKey == "" {
		ok(c, gin.H{"state": "idle", "connected": h.hasMusicSession()})
		return
	}
	if time.Now().After(h.musicLoginExpires) {
		h.clearMusicLogin()
		ok(c, gin.H{"state": "expired", "connected": h.hasMusicSession()})
		return
	}

	var result ncmQRCheckResponse
	query := url.Values{"key": {h.musicLoginKey}, "timestamp": {strconvTimestamp()}}
	if err := h.ncmGet(c.Request.Context(), "/login/qr/check", query, &result); err != nil {
		fail(c, http.StatusBadGateway, "暂时无法检查网易云登录状态")
		return
	}

	switch result.Code {
	case 801:
		ok(c, gin.H{"state": "waiting", "connected": h.hasMusicSession()})
	case 802:
		ok(c, gin.H{"state": "scanned", "connected": h.hasMusicSession()})
	case 803:
		if err := h.saveMusicSession(result.Cookie); err != nil {
			fail(c, http.StatusBadGateway, "网易云授权结果无效")
			return
		}
		h.clearMusicLogin()
		h.clearMusicSourceCache()
		ok(c, gin.H{"state": "authorized", "connected": true})
	case 800:
		h.clearMusicLogin()
		ok(c, gin.H{"state": "expired", "connected": h.hasMusicSession()})
	default:
		fail(c, http.StatusBadGateway, "暂时无法检查网易云登录状态")
	}
}

// RemoveMusicSession DELETE /api/admin/music/session removes only the local authorization record.
func (h *Handler) RemoveMusicSession(c *gin.Context) {
	if err := h.removeMusicSession(); err != nil {
		fail(c, http.StatusInternalServerError, "无法移除本机网易云授权")
		return
	}
	h.clearMusicSourceCache()
	c.Status(http.StatusNoContent)
}

func (h *Handler) hasMusicSession() bool {
	h.musicSessionMu.RLock()
	defer h.musicSessionMu.RUnlock()
	return h.musicSession.Cookie != ""
}

func (h *Handler) musicSessionCookie() string {
	h.musicSessionMu.RLock()
	defer h.musicSessionMu.RUnlock()
	return h.musicSession.Cookie
}

func (h *Handler) clearMusicLogin() {
	h.musicLoginKey = ""
	h.musicLoginExpires = time.Time{}
}

func (h *Handler) clearMusicSourceCache() {
	h.musicMu.Lock()
	defer h.musicMu.Unlock()
	h.musicSourceCache = make(map[string]musicSourceCache)
}

func (h *Handler) ncmAccountSessionAllowed() bool {
	if h.Cfg == nil {
		return false
	}
	base, err := url.Parse(h.Cfg.NCMAPIBaseURL)
	if err != nil {
		return false
	}
	host := strings.ToLower(strings.TrimSpace(base.Hostname()))
	if host == "localhost" {
		return true
	}
	ip := net.ParseIP(host)
	return ip != nil && ip.IsLoopback()
}

func (h *Handler) restoreMusicSession() error {
	path := h.musicSessionPath()
	if path == "" {
		return nil
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		return err
	}
	session, err := h.decryptMusicSession(raw)
	if err != nil {
		return err
	}
	cookie, valid := normalizeMusicCookie(session.Cookie)
	if !valid {
		return errors.New("stored music session is invalid")
	}
	h.musicSessionMu.Lock()
	h.musicSession = musicSession{Cookie: cookie}
	h.musicSessionMu.Unlock()
	return nil
}

func (h *Handler) saveMusicSession(rawCookie string) error {
	cookie, valid := normalizeMusicCookie(rawCookie)
	if !valid {
		return errors.New("music session cookie is invalid")
	}
	payload, err := h.encryptMusicSession(musicSession{Cookie: cookie})
	if err != nil {
		return err
	}
	path := h.musicSessionPath()
	if path == "" {
		return errors.New("music session path is missing")
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return err
	}
	if err := os.WriteFile(path, payload, 0o600); err != nil {
		return err
	}
	h.musicSessionMu.Lock()
	h.musicSession = musicSession{Cookie: cookie}
	h.musicSessionMu.Unlock()
	return nil
}

func (h *Handler) removeMusicSession() error {
	path := h.musicSessionPath()
	if path != "" {
		if err := os.Remove(path); err != nil && !errors.Is(err, os.ErrNotExist) {
			return err
		}
	}
	h.musicSessionMu.Lock()
	h.musicSession = musicSession{}
	h.musicSessionMu.Unlock()
	return nil
}

func (h *Handler) musicSessionPath() string {
	if h.Cfg == nil {
		return ""
	}
	return strings.TrimSpace(h.Cfg.NCMSessionFile)
}

func (h *Handler) encryptMusicSession(session musicSession) ([]byte, error) {
	plain, err := json.Marshal(session)
	if err != nil {
		return nil, err
	}
	block, err := aes.NewCipher(musicSessionKey(h.Cfg.JWTSecret))
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return nil, err
	}
	stored := storedMusicSession{
		Version:    1,
		Nonce:      base64.RawStdEncoding.EncodeToString(nonce),
		Ciphertext: base64.RawStdEncoding.EncodeToString(gcm.Seal(nil, nonce, plain, nil)),
	}
	return json.Marshal(stored)
}

func (h *Handler) decryptMusicSession(raw []byte) (musicSession, error) {
	var stored storedMusicSession
	if err := json.Unmarshal(raw, &stored); err != nil {
		return musicSession{}, err
	}
	if stored.Version != 1 || stored.Nonce == "" || stored.Ciphertext == "" {
		return musicSession{}, errors.New("stored music session has an unsupported format")
	}
	nonce, err := base64.RawStdEncoding.DecodeString(stored.Nonce)
	if err != nil {
		return musicSession{}, err
	}
	ciphertext, err := base64.RawStdEncoding.DecodeString(stored.Ciphertext)
	if err != nil {
		return musicSession{}, err
	}
	block, err := aes.NewCipher(musicSessionKey(h.Cfg.JWTSecret))
	if err != nil {
		return musicSession{}, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return musicSession{}, err
	}
	plain, err := gcm.Open(nil, nonce, ciphertext, nil)
	if err != nil {
		return musicSession{}, err
	}
	var session musicSession
	if err := json.Unmarshal(plain, &session); err != nil {
		return musicSession{}, err
	}
	return session, nil
}

func musicSessionKey(secret []byte) []byte {
	hash := sha256.New()
	_, _ = hash.Write([]byte("buchuo:ncm-session:v1:"))
	_, _ = hash.Write(secret)
	return hash.Sum(nil)
}

func normalizeMusicCookie(raw string) (string, bool) {
	cookie := strings.TrimSpace(raw)
	if cookie == "" || len(cookie) > 16*1024 || !strings.Contains(cookie, "MUSIC_U=") {
		return "", false
	}
	for _, r := range cookie {
		if r == '\r' || r == '\n' || r == 0 {
			return "", false
		}
	}
	return cookie, true
}

func validMusicQRImage(raw string) bool {
	const prefix = "data:image/png;base64,"
	return strings.HasPrefix(strings.ToLower(strings.TrimSpace(raw)), prefix) && len(raw) <= 1024*1024
}

func strconvTimestamp() string {
	return strconv.FormatInt(time.Now().UnixMilli(), 10)
}
