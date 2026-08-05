package handlers

import (
	"errors"
	"log"
	"net/http"
	"os"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"

	"buchuo/server/internal/config"
	"buchuo/server/internal/database"
	"buchuo/server/internal/models"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type Handler struct {
	DB                 *gorm.DB
	Cfg                *config.Config
	musicClient        *http.Client
	musicMu            sync.Mutex
	musicPlaylistCache musicPlaylistCache
	musicSourceCache   map[string]musicSourceCache
	musicLyricsCache   map[string]musicLyricCache
	musicSessionMu     sync.RWMutex
	musicSession       musicSession
	musicLoginMu       sync.Mutex
	musicLoginKey      string
	musicLoginExpires  time.Time
}

func New(cfg *config.Config) *Handler {
	h := &Handler{
		DB:               database.DB,
		Cfg:              cfg,
		musicClient:      &http.Client{Timeout: 10 * time.Second},
		musicSourceCache: make(map[string]musicSourceCache),
		musicLyricsCache: make(map[string]musicLyricCache),
	}
	if err := h.restoreMusicSession(); err != nil && !errors.Is(err, os.ErrNotExist) {
		log.Printf("[music] 无法载入本机网易云授权会话: %v", err)
	}
	return h
}

func lockCommentMutationPost(tx *gorm.DB, postID uint) (models.Post, error) {
	var post models.Post
	err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
		Select("id", "status").First(&post, postID).Error
	return post, err
}

func fail(c *gin.Context, code int, msg string) {
	c.AbortWithStatusJSON(code, gin.H{"error": msg})
}

func intQuery(c *gin.Context, key string, def, min, max int) int {
	v, err := strconv.Atoi(c.Query(key))
	if err != nil {
		return def
	}
	if v < min {
		return min
	}
	if v > max {
		return max
	}
	return v
}

func uintParam(c *gin.Context, key string) (uint, bool) {
	v, err := strconv.ParseUint(c.Param(key), 10, 64)
	if err != nil {
		return 0, false
	}
	return uint(v), true
}

// clip 按「字符」而不是字节截断，避免把一个汉字劈成两半。
func clip(s string, n int) string {
	s = strings.TrimSpace(s)
	r := []rune(s)
	if len(r) > n {
		return string(r[:n])
	}
	return s
}

var relPath = regexp.MustCompile(`^/[^/\\]`)

// CleanImageURL 图片地址只接受站内相对路径和 http(s) 外链。
// 这些值会直接进 <img src>，不挡住的话 javascript: 和 data:text/html 就是存储型 XSS。
func CleanImageURL(v string) string {
	s := clip(v, 500)
	if s == "" {
		return ""
	}
	if relPath.MatchString(s) {
		return s // 站内路径，且不是 //evil.com 这种协议相对地址
	}
	if strings.HasPrefix(strings.ToLower(s), "http://") || strings.HasPrefix(strings.ToLower(s), "https://") {
		return s
	}
	return ""
}

func CleanHTTPURL(v string) string {
	s := clip(v, 500)
	low := strings.ToLower(s)
	if strings.HasPrefix(low, "http://") || strings.HasPrefix(low, "https://") {
		return s
	}
	return ""
}

// decorate 把不入库的派生字段补齐：阅读时长、评论数、表情统计。
func (h *Handler) decorate(posts []models.Post) {
	if len(posts) == 0 {
		return
	}
	ids := make([]uint, 0, len(posts))
	for i := range posts {
		ids = append(ids, posts[i].ID)
	}

	// 评论数与表情各用一条聚合查询搞定，避免每篇文章都去查一次
	type cnt struct {
		PostID uint
		N      int64
	}
	var comments []cnt
	h.DB.Model(&models.Comment{}).
		Select("post_id, COUNT(*) as n").
		Where("post_id IN ? AND approved = ?", ids, true).
		Group("post_id").Scan(&comments)
	commentMap := map[uint]int64{}
	for _, r := range comments {
		commentMap[r.PostID] = r.N
	}

	var reactions []models.Reaction
	h.DB.Where("post_id IN ?", ids).Find(&reactions)
	reactMap := map[uint]map[string]int{}
	for _, r := range reactions {
		if reactMap[r.PostID] == nil {
			reactMap[r.PostID] = map[string]int{}
		}
		reactMap[r.PostID][r.Kind] = r.Count
	}

	for i := range posts {
		p := &posts[i]
		p.ReadingTime = database.ReadingTime(p.WordCount)
		p.CommentCount = commentMap[p.ID]
		m := map[string]int{}
		for _, k := range models.ReactionKinds {
			m[k] = 0
		}
		for k, v := range reactMap[p.ID] {
			if models.IsReactionKind(k) {
				m[k] = v
			}
		}
		p.ReactionMap = m
		// 列表接口不需要把整篇正文塞给前端
		p.Content = ""
	}
	h.applyNekosiaFallbackCovers(posts)
}

func ok(c *gin.Context, data any) {
	c.JSON(http.StatusOK, data)
}

type pageResult struct {
	Items any   `json:"items"`
	Total int64 `json:"total"`
	Page  int   `json:"page"`
	Size  int   `json:"size"`
}
