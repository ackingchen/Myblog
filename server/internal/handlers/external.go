package handlers

import (
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"

	"buchuo/server/internal/models"

	"github.com/gin-gonic/gin"
)

// 外部 API 统一走服务端代理，好处有三：
//   1. 前端不受对方 CORS 策略影响
//   2. 可以加缓存，不去反复打人家的接口
//   3. 对方挂了我们能优雅降级，而不是页面报错
//
// 注意这些都是固定的白名单地址，不接受前端传 URL——
// 那等于开了个 SSRF 代理。

var httpClient = &http.Client{Timeout: 6 * time.Second}

type cacheEntry struct {
	data      []byte
	expiresAt time.Time
}

var (
	cacheMu sync.RWMutex
	cache   = map[string]cacheEntry{}
)

func cacheGet(key string) ([]byte, bool) {
	cacheMu.RLock()
	defer cacheMu.RUnlock()
	e, found := cache[key]
	if !found || time.Now().After(e.expiresAt) {
		return nil, false
	}
	return e.data, true
}

func cacheSet(key string, data []byte, ttl time.Duration) {
	cacheMu.Lock()
	defer cacheMu.Unlock()
	cache[key] = cacheEntry{data: data, expiresAt: time.Now().Add(ttl)}
}

func fetchJSON(rawURL string) ([]byte, error) {
	req, err := http.NewRequest("GET", rawURL, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "buchuo-blog/2.0 (+https://github.com/)")
	req.Header.Set("Accept", "application/json")
	resp, err := httpClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	return io.ReadAll(io.LimitReader(resp.Body, 1<<20))
}

const (
	nekosiaCoverEndpoint    = "https://api.nekosia.cat/api/v1/images/cute"
	nekosiaCoverCachePrefix = "nekosia:cover:"
	nekosiaCoverCacheTTL    = 6 * time.Hour
	// Nekosia remembers images returned for this stable ID, so new fallback
	// covers are different across posts while the per-post cache keeps them stable.
	nekosiaCoverSessionID = "buchuoBlogPostCovers"
)

type nekosiaImageResponse struct {
	Success bool `json:"success"`
	Image   struct {
		Original struct {
			URL string `json:"url"`
		} `json:"original"`
		Compressed struct {
			URL string `json:"url"`
		} `json:"compressed"`
	} `json:"image"`
	Attribution struct {
		Artist struct {
			Username string `json:"username"`
			Profile  string `json:"profile"`
		} `json:"artist"`
	} `json:"attribution"`
	Source struct {
		URL string `json:"url"`
	} `json:"source"`
}

type nekosiaCover struct {
	URL         string
	Attribution *models.CoverAttribution
}

func parseNekosiaCover(body []byte) (nekosiaCover, bool) {
	var response nekosiaImageResponse
	if err := json.Unmarshal(body, &response); err != nil || !response.Success {
		return nekosiaCover{}, false
	}

	coverURL := CleanImageURL(response.Image.Compressed.URL)
	if coverURL == "" {
		coverURL = CleanImageURL(response.Image.Original.URL)
	}
	if coverURL == "" {
		return nekosiaCover{}, false
	}

	artist := clip(response.Attribution.Artist.Username, 100)
	if artist == "" {
		return nekosiaCover{URL: coverURL}, true
	}
	creditURL := CleanHTTPURL(response.Source.URL)
	if creditURL == "" {
		creditURL = CleanHTTPURL(response.Attribution.Artist.Profile)
	}

	return nekosiaCover{
		URL:         coverURL,
		Attribution: &models.CoverAttribution{Artist: artist, URL: creditURL},
	}, true
}

func nekosiaCoverEndpointURL() string {
	query := url.Values{
		"count":   {"1"},
		"rating":  {"safe"},
		"session": {"id"},
		"id":      {nekosiaCoverSessionID},
	}
	return nekosiaCoverEndpoint + "?" + query.Encode()
}

func cachedNekosiaCover(postID uint) (nekosiaCover, bool) {
	cacheKey := nekosiaCoverCachePrefix + strconv.FormatUint(uint64(postID), 10)
	if body, hit := cacheGet(cacheKey); hit {
		return parseNekosiaCover(body)
	}

	body, err := fetchJSON(nekosiaCoverEndpointURL())
	if err != nil {
		return nekosiaCover{}, false
	}
	cover, ok := parseNekosiaCover(body)
	if !ok {
		return nekosiaCover{}, false
	}
	cacheSet(cacheKey, body, nekosiaCoverCacheTTL)
	return cover, true
}

// applyNekosiaFallbackCovers only decorates public published posts. It leaves
// stored custom covers and drafts untouched, and retains the existing empty-cover
// UI when the provider is unavailable.
func (h *Handler) applyNekosiaFallbackCovers(posts []models.Post) {
	for i := range posts {
		post := &posts[i]
		if post.Status != "published" || strings.TrimSpace(post.Cover) != "" {
			continue
		}
		cover, ok := cachedNekosiaCover(post.ID)
		if !ok {
			continue
		}
		post.Cover = cover.URL
		if cover.Attribution != nil {
			post.CoverAttribution = &models.CoverAttribution{
				Artist: cover.Attribution.Artist,
				URL:    cover.Attribution.URL,
			}
		}
	}
}

/* ---------------- 一言 ---------------- */

// Hitokoto GET /api/external/hitokoto
// 缓存 60 秒：首页每次刷新都请求的话，对公益 API 不太友好。
func (h *Handler) Hitokoto(c *gin.Context) {
	const key = "hitokoto"
	if data, hit := cacheGet(key); hit {
		c.Data(http.StatusOK, "application/json; charset=utf-8", data)
		return
	}
	body, err := fetchJSON("https://v1.hitokoto.cn/?c=a&c=d&c=i&c=k&encode=json")
	if err != nil {
		// 对方不可用时给一句兜底，前端不用处理错误分支
		c.JSON(http.StatusOK, gin.H{
			"hitokoto": "日拱一卒，功不唐捐。", "from": "本站", "fallback": true,
		})
		return
	}
	cacheSet(key, body, time.Minute)
	c.Data(http.StatusOK, "application/json; charset=utf-8", body)
}

/* ---------------- Bangumi ---------------- */

type bangumiSubject struct {
	ID      int    `json:"id"`
	URL     string `json:"url"`
	Type    int    `json:"type"`
	Name    string `json:"name"`
	NameCN  string `json:"name_cn"`
	Summary string `json:"summary"`
	AirDate string `json:"air_date"`
	Images  struct {
		Large  string `json:"large"`
		Common string `json:"common"`
		Medium string `json:"medium"`
	} `json:"images"`
	Rating struct {
		Score float64 `json:"score"`
	} `json:"rating"`
}

type bangumiSearchResp struct {
	Results int              `json:"results"`
	List    []bangumiSubject `json:"list"`
}

// bangumi 的 type：1=书 2=动画 3=音乐 4=游戏 6=三次元
var kindToBangumiType = map[string]string{
	"anime": "2", "manga": "1", "book": "1", "game": "4",
}

// BangumiSearch GET /api/external/bangumi?q=&kind=
// 后台添加收藏条目时用它自动补全标题、封面和简介。
func (h *Handler) BangumiSearch(c *gin.Context) {
	keyword := clip(c.Query("q"), 60)
	if keyword == "" {
		fail(c, http.StatusBadRequest, "请输入关键词")
		return
	}
	typ := kindToBangumiType[c.Query("kind")]

	cacheKey := "bgm:" + typ + ":" + keyword
	if data, hit := cacheGet(cacheKey); hit {
		c.Data(http.StatusOK, "application/json; charset=utf-8", data)
		return
	}

	endpoint := "https://api.bgm.tv/search/subject/" + url.PathEscape(keyword) +
		"?responseGroup=small&max_results=10"
	if typ != "" {
		endpoint += "&type=" + typ
	}

	body, err := fetchJSON(endpoint)
	if err != nil {
		fail(c, http.StatusBadGateway, "Bangumi 暂时连不上，稍后再试")
		return
	}

	var parsed bangumiSearchResp
	if err := json.Unmarshal(body, &parsed); err != nil {
		// 没搜到时 bangumi 会返回一个形状不同的对象，不算错误
		c.JSON(http.StatusOK, gin.H{"items": []any{}})
		return
	}

	items := make([]gin.H, 0, len(parsed.List))
	for _, s := range parsed.List {
		title := s.NameCN
		if title == "" {
			title = s.Name
		}
		cover := s.Images.Large
		if cover == "" {
			cover = s.Images.Common
		}
		// bangumi 有时返回协议相对地址
		if strings.HasPrefix(cover, "//") {
			cover = "https:" + cover
		}
		link := s.URL
		if strings.HasPrefix(link, "http://") {
			link = "https://" + strings.TrimPrefix(link, "http://")
		}
		items = append(items, gin.H{
			"bangumiId": s.ID,
			"title":     title,
			"subtitle":  s.Name,
			"cover":     cover,
			"summary":   clip(s.Summary, 300),
			"airDate":   s.AirDate,
			"score":     s.Rating.Score,
			"link":      link,
		})
	}

	out, _ := json.Marshal(gin.H{"items": items})
	cacheSet(cacheKey, out, 10*time.Minute)
	c.Data(http.StatusOK, "application/json; charset=utf-8", out)
}
