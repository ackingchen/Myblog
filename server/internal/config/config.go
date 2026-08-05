package config

import (
	"crypto/rand"
	"encoding/hex"
	"log"
	"net/url"
	"os"
	"path/filepath"
	"strings"

	"github.com/joho/godotenv"
)

// Config 集中存放所有可通过环境变量覆盖的配置。
type Config struct {
	Port           string
	DSN            string
	JWTSecret      []byte
	CORSOrigins    []string
	UploadDir      string
	AdminUser      string
	AdminPass      string
	SiteOrigin     string
	NCMAPIBaseURL  string
	NCMPlaylistID  string
	NCMSessionFile string
}

func env(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func ncmAPIBaseURL(raw string) string {
	const fallback = "http://127.0.0.1:3001"
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || u.Host == "" || (u.Scheme != "http" && u.Scheme != "https") || u.User != nil {
		log.Printf("[config] NCM_API_BASE_URL 无效，回退到 %s", fallback)
		return fallback
	}
	u.RawQuery = ""
	u.Fragment = ""
	return strings.TrimRight(u.String(), "/")
}

func ncmPlaylistID(raw string) string {
	v := strings.TrimSpace(raw)
	if v == "" {
		return "18144070114"
	}
	for _, r := range v {
		if r < '0' || r > '9' {
			log.Printf("[config] NCM_PLAYLIST_ID 无效，使用固定歌单")
			return "18144070114"
		}
	}
	return v
}

func ncmSessionFile(raw string) string {
	if value := strings.TrimSpace(raw); value != "" {
		return filepath.Clean(value)
	}
	return filepath.Join(".", "data", "ncm-session.json")
}

// Load 依次从 .env 文件和真实环境变量读取配置，后者优先。
func Load() *Config {
	// .env 不存在也不报错——生产环境通常直接注入环境变量
	_ = godotenv.Load()

	c := &Config{
		Port:           env("PORT", "8090"),
		UploadDir:      env("UPLOAD_DIR", "./uploads"),
		AdminUser:      env("ADMIN_USER", "admin"),
		AdminPass:      env("ADMIN_PASS", "admin123"),
		SiteOrigin:     env("SITE_ORIGIN", ""),
		NCMAPIBaseURL:  ncmAPIBaseURL(env("NCM_API_BASE_URL", "http://127.0.0.1:3001")),
		NCMPlaylistID:  ncmPlaylistID(env("NCM_PLAYLIST_ID", "18144070114")),
		NCMSessionFile: ncmSessionFile(env("NCM_SESSION_FILE", "./data/ncm-session.json")),
	}

	user := env("DB_USER", "root")
	pass := env("DB_PASS", "")
	host := env("DB_HOST", "127.0.0.1")
	port := env("DB_PORT", "3306")
	name := env("DB_NAME", "buchuo_blog")
	// parseTime 让 DATETIME 直接扫进 time.Time；loc 设成本地时区，
	// 否则「今天有多少阅读」这类按天分组的统计会整体偏移
	c.DSN = user + ":" + pass + "@tcp(" + host + ":" + port + ")/" + name +
		"?charset=utf8mb4&parseTime=true&loc=Local"

	secret := env("JWT_SECRET", "")
	if secret == "" {
		// 没配就随机生成一份：安全，但进程重启后旧 token 会失效。
		// 正式部署务必在 .env 里固定下来。
		buf := make([]byte, 32)
		if _, err := rand.Read(buf); err != nil {
			log.Fatalf("生成 JWT 密钥失败: %v", err)
		}
		secret = hex.EncodeToString(buf)
		log.Println("[config] 未设置 JWT_SECRET，本次运行使用随机密钥（重启后需重新登录）")
	}
	c.JWTSecret = []byte(secret)

	c.CORSOrigins = strings.Split(
		env("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"), ",")
	for i := range c.CORSOrigins {
		c.CORSOrigins[i] = strings.TrimSpace(c.CORSOrigins[i])
	}
	return c
}

// DSNForServer 返回不带库名的 DSN，用于首次建库。
func DSNForServer() string {
	_ = godotenv.Load()
	return env("DB_USER", "root") + ":" + env("DB_PASS", "") +
		"@tcp(" + env("DB_HOST", "127.0.0.1") + ":" + env("DB_PORT", "3306") + ")/?charset=utf8mb4"
}

func DBName() string {
	_ = godotenv.Load()
	return env("DB_NAME", "buchuo_blog")
}
