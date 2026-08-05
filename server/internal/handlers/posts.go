package handlers

import (
	"net/http"
	"strings"

	"buchuo/server/internal/database"
	"buchuo/server/internal/middleware"
	"buchuo/server/internal/models"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// ListPosts GET /api/posts?page&size&tag&category&q
func (h *Handler) ListPosts(c *gin.Context) {
	page := intQuery(c, "page", 1, 1, 10000)
	size := intQuery(c, "size", 9, 1, 50)
	tag := c.Query("tag")
	category := c.Query("category")
	keyword := clip(c.Query("q"), 100)

	if keyword != "" {
		h.searchPosts(c, keyword, page, size)
		return
	}

	q := h.DB.Model(&models.Post{}).Where("status = ?", "published")
	if category != "" {
		q = q.Where("category = ?", category)
	}
	if tag != "" {
		q = q.Where("id IN (?)", h.DB.Table("post_tags").
			Select("post_tags.post_id").
			Joins("JOIN tags ON tags.id = post_tags.tag_id").
			Where("tags.name = ?", tag))
	}

	var total int64
	q.Count(&total)

	var posts []models.Post
	if err := q.Preload("Tags").
		Order("pinned DESC, created_at DESC").
		Offset((page - 1) * size).Limit(size).
		Find(&posts).Error; err != nil {
		fail(c, http.StatusInternalServerError, "查询失败")
		return
	}
	h.decorate(posts)
	ok(c, pageResult{Items: posts, Total: total, Page: page, Size: size})
}

// searchPosts 有全文索引就用 MATCH（带相关度排序），否则回退 LIKE。
func (h *Handler) searchPosts(c *gin.Context, keyword string, page, size int) {
	useFT := database.HasFulltext() && len([]rune(keyword)) >= 2

	var posts []models.Post
	var total int64
	mode := "like"

	if useFT {
		// 布尔模式下 + - * " 等是操作符，用户输入必须清掉，
		// 否则一个孤立的 + 就会让整条查询语法出错
		safe := sanitizeFT(keyword)
		if safe != "" {
			mode = "fulltext"
			expr := "MATCH(title, content) AGAINST(? IN BOOLEAN MODE)"
			base := h.DB.Model(&models.Post{}).
				Where("status = ?", "published").
				Where(expr, `"`+safe+`"`)
			base.Count(&total)
			err := base.Preload("Tags").
				Select("posts.*, "+expr+" AS score", `"`+safe+`"`).
				Order("score DESC, created_at DESC").
				Offset((page - 1) * size).Limit(size).
				Find(&posts).Error
			if err != nil {
				mode = "like" // 语法意外出错时别把搜索页整个打挂
				posts = nil
			}
		}
	}

	if mode == "like" {
		like := "%" + escapeLike(keyword) + "%"
		base := h.DB.Model(&models.Post{}).
			Where("status = ?", "published").
			Where("title LIKE ? ESCAPE '\\\\' OR content LIKE ? ESCAPE '\\\\' OR subtitle LIKE ? ESCAPE '\\\\'",
				like, like, like)
		base.Count(&total)
		base.Preload("Tags").
			Order("pinned DESC, created_at DESC").
			Offset((page - 1) * size).Limit(size).
			Find(&posts)
	}

	// 摘要换成命中关键词附近的片段，前端负责高亮
	snippets := make([]string, len(posts))
	for i := range posts {
		snippets[i] = makeSnippet(posts[i].Content, keyword, 60)
	}
	h.decorate(posts)
	for i := range posts {
		posts[i].Snippet = snippets[i]
	}

	c.JSON(http.StatusOK, gin.H{
		"items": posts, "total": total, "page": page, "size": size, "mode": mode,
	})
}

var ftOperators = strings.NewReplacer(
	"+", " ", "-", " ", "*", " ", "\"", " ", "(", " ", ")", " ",
	"~", " ", "<", " ", ">", " ", "@", " ",
)

func sanitizeFT(s string) string {
	return strings.TrimSpace(ftOperators.Replace(s))
}

// escapeLike LIKE 里的 % _ \ 是通配符，用户搜这些字符时要转义，
// 否则搜「100%」会匹配到全部文章。
func escapeLike(s string) string {
	r := strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`)
	return r.Replace(s)
}

// makeSnippet 取关键词前后各若干字，找不到就退回开头。
func makeSnippet(content, keyword string, span int) string {
	runes := []rune(content)
	idx := strings.Index(strings.ToLower(content), strings.ToLower(keyword))
	if idx < 0 {
		if len(runes) > span*2 {
			return string(runes[:span*2]) + "…"
		}
		return content
	}
	// 字节位置换算成字符位置
	pos := len([]rune(content[:idx]))
	start := pos - span/2
	if start < 0 {
		start = 0
	}
	end := start + span*2
	if end > len(runes) {
		end = len(runes)
	}
	out := string(runes[start:end])
	if start > 0 {
		out = "…" + out
	}
	if end < len(runes) {
		out += "…"
	}
	return out
}

// GetPost GET /api/posts/:slug
func (h *Handler) GetPost(c *gin.Context) {
	slug := c.Param("slug")
	var p models.Post
	if err := h.DB.Preload("Tags").Where("slug = ?", slug).First(&p).Error; err != nil {
		fail(c, http.StatusNotFound, "文章不存在")
		return
	}
	// 草稿只有登录后能看
	if p.Status != "published" && !middleware.IsLoggedIn(c) {
		fail(c, http.StatusNotFound, "文章不存在")
		return
	}

	h.DB.Model(&p).UpdateColumn("views", gorm.Expr("views + 1"))
	p.Views++
	database.LogActivity("view", &p.ID, "")

	full := p.Content
	list := []models.Post{p}
	h.decorate(list)
	p = list[0]
	p.Content = full // decorate 会清掉正文，详情页要还回来

	// 上一篇 / 下一篇
	var prev, next models.Post
	h.DB.Select("slug, title").Where("status = ? AND created_at < ?", "published", p.CreatedAt).
		Order("created_at DESC").Limit(1).Find(&prev)
	h.DB.Select("slug, title").Where("status = ? AND created_at > ?", "published", p.CreatedAt).
		Order("created_at ASC").Limit(1).Find(&next)

	// 相关阅读：标签有交集的其他文章
	var related []models.Post
	if len(p.Tags) > 0 {
		names := make([]string, 0, len(p.Tags))
		for _, t := range p.Tags {
			names = append(names, t.Name)
		}
		h.DB.Model(&models.Post{}).
			Where("status = ? AND id != ?", "published", p.ID).
			Where("id IN (?)", h.DB.Table("post_tags").
				Select("post_tags.post_id").
				Joins("JOIN tags ON tags.id = post_tags.tag_id").
				Where("tags.name IN ?", names)).
			Preload("Tags").Order("created_at DESC").Limit(3).Find(&related)
		h.decorate(related)
	}

	resp := gin.H{"post": p, "related": related}
	if prev.Slug != "" {
		resp["prev"] = gin.H{"slug": prev.Slug, "title": prev.Title}
	}
	if next.Slug != "" {
		resp["next"] = gin.H{"slug": next.Slug, "title": next.Title}
	}
	c.JSON(http.StatusOK, resp)
}

// ListTags GET /api/tags
func (h *Handler) ListTags(c *gin.Context) {
	type row struct {
		Name string `json:"name"`
		N    int64  `json:"count"`
	}
	var tags []row
	h.DB.Table("tags").
		Select("tags.name, COUNT(post_tags.post_id) as n").
		Joins("JOIN post_tags ON post_tags.tag_id = tags.id").
		Joins("JOIN posts ON posts.id = post_tags.post_id AND posts.status = 'published'").
		Group("tags.name").Order("n DESC, tags.name").Scan(&tags)

	var cats []row
	h.DB.Table("posts").
		Select("category as name, COUNT(*) as n").
		Where("status = 'published'").
		Group("category").Order("n DESC").Scan(&cats)

	ok(c, gin.H{"tags": tags, "categories": cats})
}

// Archive GET /api/archive
func (h *Handler) Archive(c *gin.Context) {
	var posts []models.Post
	h.DB.Select("slug, title, category, created_at").
		Where("status = ?", "published").
		Order("created_at DESC").Find(&posts)

	type item struct {
		Slug     string `json:"slug"`
		Title    string `json:"title"`
		Category string `json:"category"`
		Date     string `json:"date"`
	}
	groups := map[string][]item{}
	order := []string{}
	for _, p := range posts {
		y := p.CreatedAt.Format("2006")
		if _, seen := groups[y]; !seen {
			order = append(order, y)
		}
		groups[y] = append(groups[y], item{
			Slug: p.Slug, Title: p.Title, Category: p.Category,
			Date: p.CreatedAt.Format("01-02"),
		})
	}
	out := make([]gin.H, 0, len(order))
	for _, y := range order {
		out = append(out, gin.H{"year": y, "items": groups[y]})
	}
	ok(c, out)
}

// RandomPost GET /api/posts/random
func (h *Handler) RandomPost(c *gin.Context) {
	var p models.Post
	if err := h.DB.Select("slug").Where("status = ?", "published").
		Order("RAND()").Limit(1).First(&p).Error; err != nil {
		fail(c, http.StatusNotFound, "还没有文章")
		return
	}
	ok(c, gin.H{"slug": p.Slug})
}

// Stats GET /api/stats
func (h *Handler) Stats(c *gin.Context) {
	var published, drafts, comments, tags int64
	var views, words struct{ N int64 }

	h.DB.Model(&models.Post{}).Where("status = 'published'").Count(&published)
	h.DB.Model(&models.Post{}).Where("status = 'draft'").Count(&drafts)
	h.DB.Model(&models.Comment{}).Count(&comments)
	h.DB.Model(&models.Tag{}).Count(&tags)
	h.DB.Model(&models.Post{}).Select("COALESCE(SUM(views),0) as n").Scan(&views)
	h.DB.Model(&models.Post{}).Where("status = 'published'").
		Select("COALESCE(SUM(word_count),0) as n").Scan(&words)

	var moments, collection, tracks, links int64
	h.DB.Model(&models.Moment{}).Count(&moments)
	h.DB.Model(&models.CollectionItem{}).Count(&collection)
	h.DB.Model(&models.Track{}).Count(&tracks)
	h.DB.Model(&models.Link{}).Count(&links)

	ok(c, gin.H{
		"posts": published, "drafts": drafts, "views": views.N, "comments": comments,
		"tags": tags, "words": words.N, "moments": moments,
		"collection": collection, "tracks": tracks, "links": links,
	})
}
