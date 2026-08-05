package handlers

import (
	"errors"
	"net/http"
	"strings"

	"buchuo/server/internal/database"
	"buchuo/server/internal/models"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

/* ---------------- 评论 ---------------- */

type commentInput struct {
	Author   string `json:"author"`
	Website  string `json:"website"`
	Content  string `json:"content"`
	ParentID *uint  `json:"parentId"`
}

var (
	errCommentParentInvalid = errors.New("comment parent is missing or belongs to another post")
	errCommentPostClosed    = errors.New("comment post is not published")
)

func validatedCommentParentID(requested *uint, postID uint, parent *models.Comment) (*uint, error) {
	if requested == nil {
		return nil, nil
	}
	if parent == nil || parent.ID != *requested || parent.PostID != postID {
		return nil, errCommentParentInvalid
	}
	parentID := parent.ID
	return &parentID, nil
}

// ListComments GET /api/posts/:slug/comments
func (h *Handler) ListComments(c *gin.Context) {
	var p models.Post
	if err := h.DB.Select("id, status").
		Where("slug = ? AND status = ?", c.Param("slug"), "published").
		First(&p).Error; err != nil || p.Status != "published" {
		fail(c, http.StatusNotFound, "文章不存在")
		return
	}
	var rows []models.Comment
	if err := h.DB.Where("post_id = ? AND approved = ?", p.ID, true).
		Order("created_at ASC").Find(&rows).Error; err != nil {
		fail(c, http.StatusInternalServerError, "查询失败")
		return
	}
	ok(c, nestComments(rows))
}

// nestComments 把平铺的评论组装成两层：顶层 + 回复。
// 只做两层——再深的层级在窄屏上没法看，回复的回复统一挂到同一个顶层下。
func nestComments(rows []models.Comment) []models.Comment {
	byID := map[uint]*models.Comment{}
	for i := range rows {
		byID[rows[i].ID] = &rows[i]
	}
	var top []models.Comment
	for i := range rows {
		r := &rows[i]
		if r.ParentID == nil {
			continue
		}
		// 找到它所属的顶层评论
		root := byID[*r.ParentID]
		for root != nil && root.ParentID != nil {
			root = byID[*root.ParentID]
		}
		if root != nil {
			root.Replies = append(root.Replies, *r)
		}
	}
	for i := range rows {
		if rows[i].ParentID == nil {
			top = append(top, rows[i])
		}
	}
	if top == nil {
		top = []models.Comment{}
	}
	return top
}

// CreateComment POST /api/posts/:slug/comments
func (h *Handler) CreateComment(c *gin.Context) {
	var p models.Post
	if err := h.DB.Select("id, status").Where("slug = ?", c.Param("slug")).First(&p).Error; err != nil ||
		p.Status != "published" {
		fail(c, http.StatusNotFound, "文章不存在")
		return
	}
	var in commentInput
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, http.StatusBadRequest, "参数不对")
		return
	}
	author := clip(in.Author, 40)
	content := clip(in.Content, 2000)
	if author == "" || content == "" {
		fail(c, http.StatusBadRequest, "昵称和内容都不能为空")
		return
	}
	website := CleanHTTPURL(in.Website)
	if website == "" && strings.TrimSpace(in.Website) != "" {
		// 用户只写了域名，补个协议再试一次
		website = CleanHTTPURL("https://" + strings.TrimSpace(in.Website))
	}

	var cm models.Comment
	err := h.DB.Transaction(func(tx *gorm.DB) error {
		lockedPost, err := lockCommentMutationPost(tx, p.ID)
		if err != nil {
			return err
		}
		if lockedPost.Status != "published" {
			return errCommentPostClosed
		}

		// 回复目标在同一个 Post 行锁内验证，避免与后台递归删除交错后生成孤儿。
		var parent *models.Comment
		if in.ParentID != nil {
			var candidate models.Comment
			if err := tx.Select("id", "post_id").Where("id = ?", *in.ParentID).First(&candidate).Error; err != nil {
				if !errors.Is(err, gorm.ErrRecordNotFound) {
					return err
				}
			} else {
				parent = &candidate
			}
		}
		parentID, err := validatedCommentParentID(in.ParentID, p.ID, parent)
		if err != nil {
			return err
		}

		cm = models.Comment{
			PostID: p.ID, Author: author, Website: website,
			Content: content, Approved: true, ParentID: parentID,
		}
		return tx.Create(&cm).Error
	})
	if errors.Is(err, errCommentParentInvalid) {
		fail(c, http.StatusBadRequest, "回复目标不存在或不属于该文章")
		return
	}
	if errors.Is(err, gorm.ErrRecordNotFound) || errors.Is(err, errCommentPostClosed) {
		fail(c, http.StatusNotFound, "文章不存在")
		return
	}
	if err != nil {
		fail(c, http.StatusInternalServerError, "留言失败")
		return
	}
	database.LogActivity("comment", &p.ID, author)
	c.JSON(http.StatusCreated, cm)
}

/* ---------------- 表情反应 ---------------- */

type reactInput struct {
	Kind string `json:"kind"`
}

// React POST /api/posts/:slug/react
func (h *Handler) React(c *gin.Context) {
	var in reactInput
	if err := c.ShouldBindJSON(&in); err != nil || !models.IsReactionKind(in.Kind) {
		fail(c, http.StatusBadRequest, "不认识这个表情")
		return
	}
	var p models.Post
	if err := h.DB.Select("id, status").Where("slug = ?", c.Param("slug")).First(&p).Error; err != nil ||
		p.Status != "published" {
		fail(c, http.StatusNotFound, "文章不存在")
		return
	}

	// 并发下同一个 (post, kind) 可能被同时插入，靠唯一索引 + upsert 兜住
	err := h.DB.Exec(
		"INSERT INTO reactions (post_id, kind, count, created_at, updated_at) VALUES (?, ?, 1, NOW(), NOW()) "+
			"ON DUPLICATE KEY UPDATE count = count + 1, updated_at = NOW()",
		p.ID, in.Kind).Error
	if err != nil {
		fail(c, http.StatusInternalServerError, "提交失败")
		return
	}
	database.LogActivity("react", &p.ID, in.Kind)

	var rows []models.Reaction
	h.DB.Where("post_id = ?", p.ID).Find(&rows)
	out := map[string]int{}
	for _, k := range models.ReactionKinds {
		out[k] = 0
	}
	for _, r := range rows {
		if models.IsReactionKind(r.Kind) {
			out[r.Kind] = r.Count
		}
	}
	ok(c, out)
}

/* ---------------- 碎碎念 ---------------- */

// ListMoments GET /api/moments
func (h *Handler) ListMoments(c *gin.Context) {
	page := intQuery(c, "page", 1, 1, 10000)
	size := intQuery(c, "size", 20, 1, 50)

	var total int64
	h.DB.Model(&models.Moment{}).Count(&total)

	var rows []models.Moment
	h.DB.Order("created_at DESC").Offset((page - 1) * size).Limit(size).Find(&rows)
	for i := range rows {
		rows[i].ImageList = splitLines(rows[i].Images)
	}
	ok(c, pageResult{Items: rows, Total: total, Page: page, Size: size})
}

func splitLines(s string) []string {
	out := []string{}
	for _, line := range strings.Split(s, "\n") {
		if t := strings.TrimSpace(line); t != "" {
			out = append(out, t)
		}
	}
	return out
}

/* ---------------- 在追的东西 ---------------- */

// ListCollection GET /api/collection?kind&status
func (h *Handler) ListCollection(c *gin.Context) {
	q := h.DB.Model(&models.CollectionItem{})
	if k := c.Query("kind"); k != "" {
		if _, valid := models.CollectionKinds[k]; valid {
			q = q.Where("kind = ?", k)
		}
	}
	if s := c.Query("status"); s != "" {
		if _, valid := models.CollectionStatuses[s]; valid {
			q = q.Where("status = ?", s)
		}
	}
	var rows []models.CollectionItem
	// 「在看」永远排最前，「弃了」沉底
	q.Order("pinned DESC, FIELD(status,'watching','done','planned','dropped'), sort DESC, updated_at DESC").
		Find(&rows)

	// 各分类计数，供筛选栏显示
	type kc struct {
		Kind string
		N    int64
	}
	var counts []kc
	h.DB.Model(&models.CollectionItem{}).Select("kind, COUNT(*) as n").Group("kind").Scan(&counts)
	byKind := map[string]int64{}
	var total int64
	for _, r := range counts {
		byKind[r.Kind] = r.N
		total += r.N
	}

	var rated struct {
		N   int64
		Avg float64
	}
	h.DB.Model(&models.CollectionItem{}).Where("rating > 0").
		Select("COUNT(*) as n, COALESCE(AVG(rating),0) as avg").Scan(&rated)
	var done, watching int64
	h.DB.Model(&models.CollectionItem{}).Where("status = 'done'").Count(&done)
	h.DB.Model(&models.CollectionItem{}).Where("status = 'watching'").Count(&watching)

	ok(c, gin.H{
		"items":   rows,
		"summary": gin.H{"byKind": byKind, "total": total},
		"stats": gin.H{
			"total": total, "done": done, "watching": watching,
			"rated": rated.N, "avgRating": float64(int(rated.Avg*10)) / 10,
		},
		"kinds": models.CollectionKinds, "statuses": models.CollectionStatuses,
	})
}

/* ---------------- 友链 ---------------- */

// ListLinks GET /api/links
func (h *Handler) ListLinks(c *gin.Context) {
	var rows []models.Link
	h.DB.Order("sort DESC, created_at ASC").Find(&rows)
	ok(c, rows)
}

/* ---------------- 音乐 ---------------- */

// ListTracks GET /api/tracks
func (h *Handler) ListTracks(c *gin.Context) {
	var rows []models.Track
	h.DB.Order("sort DESC, created_at DESC").Find(&rows)
	ok(c, rows)
}

// PlayTrack POST /api/tracks/:id/play 记一次播放
func (h *Handler) PlayTrack(c *gin.Context) {
	id, valid := uintParam(c, "id")
	if !valid {
		fail(c, http.StatusBadRequest, "参数不对")
		return
	}
	h.DB.Model(&models.Track{}).Where("id = ?", id).
		UpdateColumn("plays", gorm.Expr("plays + 1"))
	c.Status(http.StatusNoContent)
}

/* ---------------- 站点设置 ---------------- */

// PublicSettings GET /api/settings 只暴露前台需要的键。
func (h *Handler) PublicSettings(c *gin.Context) {
	all := database.AllSettings()
	allow := []string{
		"site_title", "site_subtitle", "site_description", "author_name",
		"author_bio", "footer_note", "site_banner", "author_avatar",
		"mascot_image", "mascot_hint", "default_cover", "icp",
		"home_notice_title", "home_notice_content",
	}
	out := map[string]string{}
	for _, k := range allow {
		out[k] = all[k]
	}
	ok(c, out)
}
