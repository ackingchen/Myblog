package middleware

import (
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"buchuo/server/internal/config"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
)

const CtxUserID = "uid"
const CtxUsername = "uname"

// Claims JWT 载荷。
type Claims struct {
	UserID   uint   `json:"uid"`
	Username string `json:"uname"`
	jwt.RegisteredClaims
}

func IssueToken(cfg *config.Config, id uint, username string, ttl time.Duration) (string, error) {
	claims := Claims{
		UserID:   id,
		Username: username,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(ttl)),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
		},
	}
	return jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString(cfg.JWTSecret)
}

func parse(cfg *config.Config, raw string) (*Claims, error) {
	tok, err := jwt.ParseWithClaims(raw, &Claims{}, func(t *jwt.Token) (interface{}, error) {
		// 只接受 HMAC：不锁定算法的话，攻击者可以把 alg 改成 none 或 RS256 绕过校验
		if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, jwt.ErrSignatureInvalid
		}
		return cfg.JWTSecret, nil
	})
	if err != nil {
		return nil, err
	}
	claims, ok := tok.Claims.(*Claims)
	if !ok || !tok.Valid {
		return nil, jwt.ErrTokenInvalidClaims
	}
	return claims, nil
}

func bearer(c *gin.Context) string {
	h := c.GetHeader("Authorization")
	if strings.HasPrefix(h, "Bearer ") {
		return strings.TrimSpace(h[7:])
	}
	return ""
}

// Auth 强制登录。
func Auth(cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
		claims, err := parse(cfg, bearer(c))
		if err != nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "请先登录"})
			return
		}
		c.Set(CtxUserID, claims.UserID)
		c.Set(CtxUsername, claims.Username)
		c.Next()
	}
}

// OptionalAuth 有 token 就解析，没有也放行——用于「登录后能看草稿」这类场景。
func OptionalAuth(cfg *config.Config) gin.HandlerFunc {
	return func(c *gin.Context) {
		if raw := bearer(c); raw != "" {
			if claims, err := parse(cfg, raw); err == nil {
				c.Set(CtxUserID, claims.UserID)
				c.Set(CtxUsername, claims.Username)
			}
		}
		c.Next()
	}
}

func IsLoggedIn(c *gin.Context) bool {
	_, ok := c.Get(CtxUserID)
	return ok
}

/* ---------------- 限流 ---------------- */

type bucket struct {
	mu   sync.Mutex
	hits map[string][]time.Time
}

var buckets sync.Map // name -> *bucket

// RateLimit 滑动窗口限流，按 IP 计数。
func RateLimit(name string, max int, window time.Duration) gin.HandlerFunc {
	v, _ := buckets.LoadOrStore(name, &bucket{hits: map[string][]time.Time{}})
	b := v.(*bucket)

	return func(c *gin.Context) {
		key := c.ClientIP()
		now := time.Now()
		cutoff := now.Add(-window)

		b.mu.Lock()
		kept := b.hits[key][:0]
		for _, t := range b.hits[key] {
			if t.After(cutoff) {
				kept = append(kept, t)
			}
		}
		if len(kept) >= max {
			b.hits[key] = kept
			retry := int(kept[0].Add(window).Sub(now).Seconds()) + 1
			b.mu.Unlock()
			c.Header("Retry-After", strconv.Itoa(retry))
			c.AbortWithStatusJSON(http.StatusTooManyRequests,
				gin.H{"error": "操作太频繁了，请稍后再试", "retryAfter": retry})
			return
		}
		b.hits[key] = append(kept, now)
		b.mu.Unlock()
		c.Next()
	}
}

// StartSweeper 定期清掉过期的限流桶，避免 map 随扫描流量无限增长。
func StartSweeper() {
	go func() {
		for range time.Tick(10 * time.Minute) {
			cutoff := time.Now().Add(-time.Hour)
			buckets.Range(func(_, v any) bool {
				b := v.(*bucket)
				b.mu.Lock()
				for k, list := range b.hits {
					kept := list[:0]
					for _, t := range list {
						if t.After(cutoff) {
							kept = append(kept, t)
						}
					}
					if len(kept) == 0 {
						delete(b.hits, k)
					} else {
						b.hits[k] = kept
					}
				}
				b.mu.Unlock()
				return true
			})
		}
	}()
}

/* ---------------- 本机限定 ---------------- */

// LocalOnly 只允许从服务器本机直连访问。
//
// 反向代理通常和服务跑在同一台机器上，那时所有访客的 RemoteAddr 都是 127.0.0.1。
// 所以只要请求带了任何转发头，就不认它是本机——宁可把自己挡在外面，
// 也不能把控制台暴露给全世界。
func LocalOnly() gin.HandlerFunc {
	return func(c *gin.Context) {
		notFound := func() {
			// 回 404 而不是 403：连「这里有个后台」都不暴露
			c.AbortWithStatusJSON(http.StatusNotFound, gin.H{"error": "not found"})
		}
		for _, h := range []string{"X-Forwarded-For", "X-Real-IP", "Forwarded"} {
			if c.GetHeader(h) != "" {
				notFound()
				return
			}
		}
		ip := c.RemoteIP()
		if ip != "127.0.0.1" && ip != "::1" && !strings.HasPrefix(ip, "127.") {
			notFound()
			return
		}
		c.Next()
	}
}

/* ---------------- 安全响应头 ---------------- */

func SecurityHeaders() gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Header("X-Content-Type-Options", "nosniff")
		c.Header("Referrer-Policy", "strict-origin-when-cross-origin")
		c.Header("X-Frame-Options", "DENY")
		c.Header("Permissions-Policy", "geolocation=(), microphone=(), camera=()")
		c.Next()
	}
}
