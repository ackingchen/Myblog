package handlers

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"buchuo/server/internal/database"
	"buchuo/server/internal/middleware"
	"buchuo/server/internal/models"

	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

/* ---------------- 登录 ---------------- */

type loginInput struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

func (h *Handler) Login(c *gin.Context) {
	var in loginInput
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, http.StatusBadRequest, "参数不对")
		return
	}
	var u models.User
	err := h.DB.Where("username = ?", strings.TrimSpace(in.Username)).First(&u).Error
	// 用户不存在和密码错误返回同一句话，避免被用来枚举用户名
	if err != nil || bcrypt.CompareHashAndPassword([]byte(u.Password), []byte(in.Password)) != nil {
		fail(c, http.StatusUnauthorized, "用户名或密码不对")
		return
	}
	token, err := middleware.IssueToken(h.Cfg, u.ID, u.Username, 14*24*time.Hour)
	if err != nil {
		fail(c, http.StatusInternalServerError, "签发令牌失败")
		return
	}
	ok(c, gin.H{"token": token, "user": u})
}

func (h *Handler) Me(c *gin.Context) {
	uid, _ := c.Get(middleware.CtxUserID)
	var u models.User
	if err := h.DB.First(&u, uid).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			fail(c, http.StatusUnauthorized, "请先登录")
		} else {
			fail(c, http.StatusInternalServerError, "读取账号失败")
		}
		return
	}
	ok(c, u)
}

type passwordInput struct {
	Current string `json:"current"`
	Next    string `json:"next"`
}

func failLookup(c *gin.Context, err error, notFoundMessage string) bool {
	if err == nil {
		return false
	}
	if errors.Is(err, gorm.ErrRecordNotFound) {
		fail(c, http.StatusNotFound, notFoundMessage)
	} else {
		fail(c, http.StatusInternalServerError, "查询失败")
	}
	return true
}

func failDelete(c *gin.Context, result *gorm.DB, notFoundMessage string) bool {
	if result.Error != nil {
		fail(c, http.StatusInternalServerError, "删除失败")
		return true
	}
	if result.RowsAffected == 0 {
		fail(c, http.StatusNotFound, notFoundMessage)
		return true
	}
	return false
}

func (h *Handler) ChangePassword(c *gin.Context) {
	var in passwordInput
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, http.StatusBadRequest, "参数不对")
		return
	}
	uid, _ := c.Get(middleware.CtxUserID)
	var u models.User
	if err := h.DB.First(&u, uid).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			fail(c, http.StatusUnauthorized, "请先登录")
		} else {
			fail(c, http.StatusInternalServerError, "读取账号失败")
		}
		return
	}
	if bcrypt.CompareHashAndPassword([]byte(u.Password), []byte(in.Current)) != nil {
		fail(c, http.StatusBadRequest, "当前密码不正确")
		return
	}
	if len([]rune(in.Next)) < 8 {
		fail(c, http.StatusBadRequest, "新密码至少 8 位")
		return
	}
	if len([]byte(in.Next)) > 72 {
		fail(c, http.StatusBadRequest, "新密码不能超过 72 字节")
		return
	}
	hashed, err := database.HashPassword(in.Next)
	if err != nil {
		fail(c, http.StatusInternalServerError, "密码处理失败")
		return
	}
	if err := h.DB.Model(&u).Update("password", hashed).Error; err != nil {
		fail(c, http.StatusInternalServerError, "密码更新失败")
		return
	}
	ok(c, gin.H{"message": "密码已更新"})
}

/* ---------------- 文章 ---------------- */

type postInput struct {
	Title    string   `json:"title"`
	Subtitle string   `json:"subtitle"`
	Excerpt  string   `json:"excerpt"`
	Content  string   `json:"content"`
	Cover    string   `json:"cover"`
	Category string   `json:"category"`
	Status   string   `json:"status"`
	Slug     string   `json:"slug"`
	Pinned   bool     `json:"pinned"`
	Tags     []string `json:"tags"`
}

var errInvalidPostStatus = errors.New("invalid post status")

func (h *Handler) normalizePost(in postInput, p *models.Post, existingSlug string) error {
	p.Title = clip(in.Title, 200)
	if p.Title == "" {
		p.Title = "无题"
	}
	p.Subtitle = clip(in.Subtitle, 200)
	p.Content = in.Content
	p.Cover = CleanImageURL(in.Cover)
	p.Category = clip(in.Category, 50)
	if p.Category == "" {
		p.Category = "随笔"
	}
	if in.Status == "" {
		if p.ID == 0 || (p.Status != "draft" && p.Status != "published") {
			p.Status = "draft"
		}
	} else if in.Status == "draft" || in.Status == "published" {
		p.Status = in.Status
	} else {
		return errInvalidPostStatus
	}
	p.Pinned = in.Pinned
	p.WordCount = database.CountWords(in.Content)
	p.Excerpt = clip(in.Excerpt, 300)
	if p.Excerpt == "" {
		p.Excerpt = autoExcerptPublic(in.Content, 90)
	}

	want := clip(in.Slug, 200)
	if want == "" {
		want = p.Title
	}
	slug := database.Slugify(want)
	if slug != existingSlug {
		var err error
		slug, err = h.uniqueSlug(slug, p.ID)
		if err != nil {
			return err
		}
	}
	p.Slug = slug
	return nil
}

func autoExcerptPublic(md string, n int) string {
	return database.AutoExcerpt(md, n)
}

func (h *Handler) uniqueSlug(base string, excludeID uint) (string, error) {
	slug := base
	for i := 2; ; i++ {
		var n int64
		if err := h.DB.Model(&models.Post{}).Where("slug = ? AND id != ?", slug, excludeID).Count(&n).Error; err != nil {
			return "", err
		}
		if n == 0 {
			return slug, nil
		}
		slug = fmt.Sprintf("%s-%d", base, i)
	}
}

func (h *Handler) syncTags(db *gorm.DB, p *models.Post, names []string) error {
	seen := map[string]bool{}
	tags := make([]models.Tag, 0, len(names))
	for _, raw := range names {
		n := clip(raw, 40)
		if n == "" || seen[n] {
			continue
		}
		seen[n] = true
		var t models.Tag
		if err := db.Where("name = ?", n).First(&t).Error; errors.Is(err, gorm.ErrRecordNotFound) {
			t = models.Tag{Name: n}
			if err := db.Create(&t).Error; err != nil {
				return err
			}
		} else if err != nil {
			return err
		}
		tags = append(tags, t)
	}
	if err := db.Model(p).Association("Tags").Replace(tags); err != nil {
		return err
	}
	// 清掉不再被任何文章引用的标签
	return db.Exec("DELETE FROM tags WHERE id NOT IN (SELECT tag_id FROM post_tags)").Error
}

// AdminListPosts 后台列表，包含草稿
func (h *Handler) AdminListPosts(c *gin.Context) {
	page := intQuery(c, "page", 1, 1, 10000)
	size := intQuery(c, "size", 50, 1, 200)
	var total int64
	h.DB.Model(&models.Post{}).Count(&total)
	var posts []models.Post
	h.DB.Preload("Tags").Order("pinned DESC, created_at DESC").
		Offset((page - 1) * size).Limit(size).Find(&posts)
	h.decorate(posts)
	ok(c, pageResult{Items: posts, Total: total, Page: page, Size: size})
}

func (h *Handler) AdminGetPost(c *gin.Context) {
	id, valid := uintParam(c, "id")
	if !valid {
		fail(c, http.StatusBadRequest, "参数不对")
		return
	}
	var p models.Post
	if err := h.DB.Preload("Tags").First(&p, id).Error; err != nil {
		fail(c, http.StatusNotFound, "文章不存在")
		return
	}
	p.ReadingTime = database.ReadingTime(p.WordCount)
	ok(c, p)
}

func (h *Handler) CreatePost(c *gin.Context) {
	var in postInput
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, http.StatusBadRequest, "参数不对")
		return
	}
	var p models.Post
	if err := h.normalizePost(in, &p, ""); err != nil {
		if errors.Is(err, errInvalidPostStatus) {
			fail(c, http.StatusBadRequest, "文章状态不正确")
		} else {
			fail(c, http.StatusInternalServerError, "查询失败")
		}
		return
	}
	err := h.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&p).Error; err != nil {
			return err
		}
		if err := h.syncTags(tx, &p, in.Tags); err != nil {
			return err
		}
		return tx.Preload("Tags").First(&p, p.ID).Error
	})
	if err != nil {
		fail(c, http.StatusInternalServerError, "保存失败")
		return
	}
	c.JSON(http.StatusCreated, p)
}

func (h *Handler) UpdatePost(c *gin.Context) {
	id, valid := uintParam(c, "id")
	if !valid {
		fail(c, http.StatusBadRequest, "参数不对")
		return
	}
	var p models.Post
	if failLookup(c, h.DB.First(&p, id).Error, "文章不存在") {
		return
	}
	var in postInput
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, http.StatusBadRequest, "参数不对")
		return
	}
	existing := p.Slug
	if err := h.normalizePost(in, &p, existing); err != nil {
		if errors.Is(err, errInvalidPostStatus) {
			fail(c, http.StatusBadRequest, "文章状态不正确")
		} else {
			fail(c, http.StatusInternalServerError, "查询失败")
		}
		return
	}
	err := h.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Save(&p).Error; err != nil {
			return err
		}
		if err := h.syncTags(tx, &p, in.Tags); err != nil {
			return err
		}
		return tx.Preload("Tags").First(&p, p.ID).Error
	})
	if err != nil {
		fail(c, http.StatusInternalServerError, "保存失败")
		return
	}
	ok(c, p)
}

func (h *Handler) DeletePost(c *gin.Context) {
	id, valid := uintParam(c, "id")
	if !valid {
		fail(c, http.StatusBadRequest, "参数不对")
		return
	}
	err := h.DB.Transaction(func(tx *gorm.DB) error {
		var post models.Post
		if err := tx.Select("id").First(&post, id).Error; err != nil {
			return err
		}
		if err := tx.Where("post_id = ?", id).Delete(&models.Comment{}).Error; err != nil {
			return err
		}
		if err := tx.Where("post_id = ?", id).Delete(&models.Reaction{}).Error; err != nil {
			return err
		}
		if err := tx.Exec("DELETE FROM post_tags WHERE post_id = ?", id).Error; err != nil {
			return err
		}
		if err := tx.Delete(&models.Post{}, id).Error; err != nil {
			return err
		}
		return tx.Exec("DELETE FROM tags WHERE id NOT IN (SELECT tag_id FROM post_tags)").Error
	})
	if errors.Is(err, gorm.ErrRecordNotFound) {
		fail(c, http.StatusNotFound, "文章不存在")
		return
	}
	if err != nil {
		fail(c, http.StatusInternalServerError, "删除失败")
		return
	}
	ok(c, gin.H{"message": "已删除"})
}

/* ---------------- 评论管理 ---------------- */

func (h *Handler) AdminListComments(c *gin.Context) {
	var rows []models.Comment
	h.DB.Order("created_at DESC").Limit(200).Find(&rows)
	// 附上所属文章，后台列表才知道这条评论在哪
	ids := make([]uint, 0, len(rows))
	for _, r := range rows {
		ids = append(ids, r.PostID)
	}
	var posts []models.Post
	h.DB.Select("id, title, slug").Where("id IN ?", ids).Find(&posts)
	byID := map[uint]models.Post{}
	for _, p := range posts {
		byID[p.ID] = p
	}
	for i := range rows {
		if p, found := byID[rows[i].PostID]; found {
			rows[i].PostInfo = &models.Post{Slug: p.Slug, Title: p.Title}
		}
	}
	ok(c, rows)
}

func commentSubtreeIDs(targetID, postID uint, rows []models.Comment) []uint {
	children := make(map[uint][]uint)
	targetFound := false
	for _, row := range rows {
		if row.PostID != postID {
			continue
		}
		if row.ID == targetID {
			targetFound = true
		}
		if row.ParentID == nil {
			continue
		}
		children[*row.ParentID] = append(children[*row.ParentID], row.ID)
	}
	if !targetFound {
		return nil
	}

	ids := make([]uint, 0, len(rows))
	queue := []uint{targetID}
	seen := make(map[uint]struct{}, len(rows))
	for len(queue) > 0 {
		id := queue[0]
		queue = queue[1:]
		if _, found := seen[id]; found {
			continue
		}
		seen[id] = struct{}{}
		ids = append(ids, id)
		queue = append(queue, children[id]...)
	}
	return ids
}

func (h *Handler) DeleteComment(c *gin.Context) {
	id, valid := uintParam(c, "id")
	if !valid {
		fail(c, http.StatusBadRequest, "参数不对")
		return
	}
	var targetRef models.Comment
	if failLookup(c, h.DB.Select("id", "post_id").First(&targetRef, id).Error, "留言不存在") {
		return
	}
	err := h.DB.Transaction(func(tx *gorm.DB) error {
		if _, err := lockCommentMutationPost(tx, targetRef.PostID); err != nil {
			return err
		}

		var target models.Comment
		if err := tx.Select("id", "post_id").
			Where("id = ? AND post_id = ?", id, targetRef.PostID).First(&target).Error; err != nil {
			return err
		}

		var rows []models.Comment
		if err := tx.Select("id", "post_id", "parent_id").Where("post_id = ?", target.PostID).Find(&rows).Error; err != nil {
			return err
		}
		ids := commentSubtreeIDs(target.ID, target.PostID, rows)
		return tx.Where("post_id = ? AND id IN ?", target.PostID, ids).Delete(&models.Comment{}).Error
	})
	if errors.Is(err, gorm.ErrRecordNotFound) {
		fail(c, http.StatusNotFound, "留言不存在")
		return
	}
	if err != nil {
		fail(c, http.StatusInternalServerError, "删除失败")
		return
	}
	ok(c, gin.H{"message": "已删除"})
}

/* ---------------- 碎碎念 ---------------- */

type momentInput struct {
	Content  string   `json:"content"`
	Mood     string   `json:"mood"`
	Location string   `json:"location"`
	Images   []string `json:"images"`
}

func (h *Handler) CreateMoment(c *gin.Context) {
	var in momentInput
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, http.StatusBadRequest, "参数不对")
		return
	}
	content := clip(in.Content, 2000)
	if content == "" {
		fail(c, http.StatusBadRequest, "内容不能为空")
		return
	}
	clean := []string{}
	for _, s := range in.Images {
		if u := CleanImageURL(s); u != "" {
			clean = append(clean, u)
		}
		if len(clean) >= 9 {
			break
		}
	}
	m := models.Moment{
		Content: content, Mood: clip(in.Mood, 8),
		Location: clip(in.Location, 64), Images: strings.Join(clean, "\n"),
	}
	if err := h.DB.Create(&m).Error; err != nil {
		fail(c, http.StatusInternalServerError, "发布失败")
		return
	}
	database.LogActivity("moment", nil, clip(content, 40))
	m.ImageList = clean
	c.JSON(http.StatusCreated, m)
}

func (h *Handler) DeleteMoment(c *gin.Context) {
	id, valid := uintParam(c, "id")
	if !valid {
		fail(c, http.StatusBadRequest, "参数不对")
		return
	}
	if failDelete(c, h.DB.Delete(&models.Moment{}, id), "碎碎念不存在") {
		return
	}
	ok(c, gin.H{"message": "已删除"})
}

/* ---------------- 在追的东西 ---------------- */

type collectionInput struct {
	Kind      string `json:"kind"`
	Title     string `json:"title"`
	Subtitle  string `json:"subtitle"`
	Cover     string `json:"cover"`
	Status    string `json:"status"`
	Rating    int    `json:"rating"`
	Progress  string `json:"progress"`
	Comment   string `json:"comment"`
	Link      string `json:"link"`
	BangumiID int    `json:"bangumiId"`
	Pinned    bool   `json:"pinned"`
	Sort      int    `json:"sort"`
}

func (h *Handler) applyCollection(in collectionInput, it *models.CollectionItem) {
	if _, valid := models.CollectionKinds[in.Kind]; valid {
		it.Kind = in.Kind
	} else {
		it.Kind = "anime"
	}
	if _, valid := models.CollectionStatuses[in.Status]; valid {
		it.Status = in.Status
	} else {
		it.Status = "watching"
	}
	r := in.Rating
	if r < 0 {
		r = 0
	}
	if r > 10 {
		r = 10
	}
	it.Rating = r
	it.Title = clip(in.Title, 200)
	if it.Title == "" {
		it.Title = "无题"
	}
	it.Subtitle = clip(in.Subtitle, 200)
	it.Cover = CleanImageURL(in.Cover)
	it.Progress = clip(in.Progress, 60)
	it.Comment = clip(in.Comment, 1000)
	it.Link = CleanHTTPURL(in.Link)
	it.BangumiID = in.BangumiID
	it.Pinned = in.Pinned
	it.Sort = in.Sort
}

func (h *Handler) CreateCollection(c *gin.Context) {
	var in collectionInput
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, http.StatusBadRequest, "参数不对")
		return
	}
	var it models.CollectionItem
	h.applyCollection(in, &it)
	if err := h.DB.Create(&it).Error; err != nil {
		fail(c, http.StatusInternalServerError, "保存失败")
		return
	}
	c.JSON(http.StatusCreated, it)
}

func (h *Handler) UpdateCollection(c *gin.Context) {
	id, valid := uintParam(c, "id")
	if !valid {
		fail(c, http.StatusBadRequest, "参数不对")
		return
	}
	var it models.CollectionItem
	if failLookup(c, h.DB.First(&it, id).Error, "条目不存在") {
		return
	}
	var in collectionInput
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, http.StatusBadRequest, "参数不对")
		return
	}
	h.applyCollection(in, &it)
	if err := h.DB.Save(&it).Error; err != nil {
		fail(c, http.StatusInternalServerError, "保存失败")
		return
	}
	ok(c, it)
}

func (h *Handler) DeleteCollection(c *gin.Context) {
	id, valid := uintParam(c, "id")
	if !valid {
		fail(c, http.StatusBadRequest, "参数不对")
		return
	}
	if failDelete(c, h.DB.Delete(&models.CollectionItem{}, id), "条目不存在") {
		return
	}
	ok(c, gin.H{"message": "已删除"})
}

/* ---------------- 友链 ---------------- */

type linkInput struct {
	Name   string `json:"name"`
	URL    string `json:"url"`
	Avatar string `json:"avatar"`
	Note   string `json:"note"`
	Sort   int    `json:"sort"`
}

func (h *Handler) CreateLink(c *gin.Context) {
	var in linkInput
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, http.StatusBadRequest, "参数不对")
		return
	}
	url := CleanHTTPURL(in.URL)
	if url == "" {
		fail(c, http.StatusBadRequest, "地址必须以 http(s):// 开头")
		return
	}
	l := models.Link{
		Name: clip(in.Name, 60), URL: url,
		Avatar: CleanImageURL(in.Avatar), Note: clip(in.Note, 200), Sort: in.Sort,
	}
	if l.Name == "" {
		l.Name = "未命名"
	}
	if err := h.DB.Create(&l).Error; err != nil {
		fail(c, http.StatusInternalServerError, "保存失败")
		return
	}
	c.JSON(http.StatusCreated, l)
}

func (h *Handler) UpdateLink(c *gin.Context) {
	id, valid := uintParam(c, "id")
	if !valid {
		fail(c, http.StatusBadRequest, "参数不对")
		return
	}
	var l models.Link
	if failLookup(c, h.DB.First(&l, id).Error, "友链不存在") {
		return
	}
	var in linkInput
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, http.StatusBadRequest, "参数不对")
		return
	}
	url := CleanHTTPURL(in.URL)
	if url == "" {
		fail(c, http.StatusBadRequest, "地址必须以 http(s):// 开头")
		return
	}
	l.Name, l.URL = clip(in.Name, 60), url
	l.Avatar, l.Note, l.Sort = CleanImageURL(in.Avatar), clip(in.Note, 200), in.Sort
	if err := h.DB.Save(&l).Error; err != nil {
		fail(c, http.StatusInternalServerError, "保存失败")
		return
	}
	ok(c, l)
}

func (h *Handler) DeleteLink(c *gin.Context) {
	id, valid := uintParam(c, "id")
	if !valid {
		fail(c, http.StatusBadRequest, "参数不对")
		return
	}
	if failDelete(c, h.DB.Delete(&models.Link{}, id), "友链不存在") {
		return
	}
	ok(c, gin.H{"message": "已删除"})
}

/* ---------------- 音乐 ---------------- */

type trackInput struct {
	Title    string `json:"title"`
	Artist   string `json:"artist"`
	Album    string `json:"album"`
	Cover    string `json:"cover"`
	Src      string `json:"src"`
	Duration int    `json:"duration"`
	Sort     int    `json:"sort"`
}

func (h *Handler) applyTrack(in trackInput, t *models.Track) bool {
	src := clip(in.Src, 1000)
	low := strings.ToLower(src)
	// 音频地址同样只收站内路径和 http(s)
	if !(relPath.MatchString(src) || strings.HasPrefix(low, "http://") || strings.HasPrefix(low, "https://")) {
		return false
	}
	t.Title = clip(in.Title, 200)
	if t.Title == "" {
		t.Title = "未命名"
	}
	t.Artist = clip(in.Artist, 200)
	t.Album = clip(in.Album, 200)
	t.Cover = CleanImageURL(in.Cover)
	t.Src = src
	duration := in.Duration
	if duration < 0 {
		duration = 0
	}
	t.Duration = duration
	t.Sort = in.Sort
	return true
}

func (h *Handler) CreateTrack(c *gin.Context) {
	var in trackInput
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, http.StatusBadRequest, "参数不对")
		return
	}
	var t models.Track
	if !h.applyTrack(in, &t) {
		fail(c, http.StatusBadRequest, "音频地址必须是站内路径或 http(s) 链接")
		return
	}
	if err := h.DB.Create(&t).Error; err != nil {
		fail(c, http.StatusInternalServerError, "保存失败")
		return
	}
	c.JSON(http.StatusCreated, t)
}

func (h *Handler) UpdateTrack(c *gin.Context) {
	id, valid := uintParam(c, "id")
	if !valid {
		fail(c, http.StatusBadRequest, "参数不对")
		return
	}
	var t models.Track
	if failLookup(c, h.DB.First(&t, id).Error, "曲目不存在") {
		return
	}
	var in trackInput
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, http.StatusBadRequest, "参数不对")
		return
	}
	if !h.applyTrack(in, &t) {
		fail(c, http.StatusBadRequest, "音频地址必须是站内路径或 http(s) 链接")
		return
	}
	if err := h.DB.Save(&t).Error; err != nil {
		fail(c, http.StatusInternalServerError, "保存失败")
		return
	}
	ok(c, t)
}

func (h *Handler) DeleteTrack(c *gin.Context) {
	id, valid := uintParam(c, "id")
	if !valid {
		fail(c, http.StatusBadRequest, "参数不对")
		return
	}
	if failDelete(c, h.DB.Delete(&models.Track{}, id), "曲目不存在") {
		return
	}
	ok(c, gin.H{"message": "已删除"})
}

/* ---------------- 媒体库 ---------------- */

// 按文件头判断类型：扩展名和 Content-Type 都是客户端说了算的。
// SVG 是 XML，可以内嵌 <script>，由本站同源提供出去就是 XSS，所以不在白名单里。
var signatures = []struct {
	Ext, Mime string
	Match     func([]byte) bool
}{
	{"png", "image/png", func(b []byte) bool {
		return len(b) > 8 && string(b[:8]) == "\x89PNG\r\n\x1a\n"
	}},
	{"jpg", "image/jpeg", func(b []byte) bool {
		return len(b) > 3 && b[0] == 0xFF && b[1] == 0xD8 && b[2] == 0xFF
	}},
	{"gif", "image/gif", func(b []byte) bool {
		return len(b) > 6 && (string(b[:6]) == "GIF87a" || string(b[:6]) == "GIF89a")
	}},
	{"webp", "image/webp", func(b []byte) bool {
		return len(b) > 12 && string(b[:4]) == "RIFF" && string(b[8:12]) == "WEBP"
	}},
	{"mp3", "audio/mpeg", func(b []byte) bool {
		return len(b) > 3 && (string(b[:3]) == "ID3" || (b[0] == 0xFF && (b[1]&0xE0) == 0xE0))
	}},
	{"flac", "audio/flac", func(b []byte) bool {
		return len(b) > 4 && string(b[:4]) == "fLaC"
	}},
	{"ogg", "audio/ogg", func(b []byte) bool {
		return len(b) > 4 && string(b[:4]) == "OggS"
	}},
	{"m4a", "audio/mp4", func(b []byte) bool {
		return len(b) > 12 && string(b[4:8]) == "ftyp"
	}},
}

const maxUpload = 20 << 20 // 20 MB，音频比图片大

var unsafeName = strings.NewReplacer("/", "-", "\\", "-", "..", "-", " ", "-")

func (h *Handler) Upload(c *gin.Context) {
	file, err := c.FormFile("file")
	if err != nil {
		fail(c, http.StatusBadRequest, "没有收到文件")
		return
	}
	if file.Size > maxUpload {
		fail(c, http.StatusRequestEntityTooLarge, "文件超过 20 MB")
		return
	}
	src, err := file.Open()
	if err != nil {
		fail(c, http.StatusBadRequest, "读取失败")
		return
	}
	defer src.Close()

	head := make([]byte, 512)
	n, _ := src.Read(head)
	head = head[:n]

	var ext, mime string
	for _, s := range signatures {
		if s.Match(head) {
			ext, mime = s.Ext, s.Mime
			break
		}
	}
	if ext == "" {
		fail(c, http.StatusBadRequest, "只接受 PNG / JPG / GIF / WebP 图片或 MP3 / FLAC / OGG / M4A 音频")
		return
	}

	base := strings.TrimSuffix(filepath.Base(file.Filename), filepath.Ext(file.Filename))
	base = unsafeName.Replace(base)
	base = clip(base, 40)
	if base == "" {
		base = "file"
	}
	rnd := make([]byte, 4)
	rand.Read(rnd)
	name := fmt.Sprintf("%d-%s-%s.%s", time.Now().UnixMilli(), hex.EncodeToString(rnd), base, ext)

	if err := os.MkdirAll(h.Cfg.UploadDir, 0o755); err != nil {
		fail(c, http.StatusInternalServerError, "创建目录失败")
		return
	}
	// 用 SaveUploadedFile 重新读一遍：上面已经消耗掉了前 512 字节
	path := filepath.Join(h.Cfg.UploadDir, name)
	if err := c.SaveUploadedFile(file, path); err != nil {
		fail(c, http.StatusInternalServerError, "写入失败")
		return
	}

	m := models.Media{
		Filename: name, Original: clip(file.Filename, 200),
		Mime: mime, Bytes: file.Size,
	}
	if err := h.DB.Create(&m).Error; err != nil {
		if cleanupErr := removeMediaFileWithRetry(path, os.Remove, time.Sleep); cleanupErr != nil {
			fmt.Printf("[media] 清理未入库文件失败 %s: %v\n", path, cleanupErr)
		}
		fail(c, http.StatusInternalServerError, "保存媒体记录失败")
		return
	}
	m.URL = "/uploads/" + name
	c.JSON(http.StatusCreated, m)
}

func (h *Handler) ListMedia(c *gin.Context) {
	var rows []models.Media
	h.DB.Order("created_at DESC").Limit(300).Find(&rows)
	for i := range rows {
		rows[i].URL = "/uploads/" + rows[i].Filename
	}
	var total struct{ N int64 }
	h.DB.Model(&models.Media{}).Select("COALESCE(SUM(bytes),0) as n").Scan(&total)
	ok(c, gin.H{"items": rows, "totalBytes": total.N})
}

const (
	mediaRemoveAttempts   = 6
	mediaRemoveRetryDelay = 50 * time.Millisecond
)

func renameMediaFileWithRetry(
	from string,
	to string,
	renameFile func(string, string) error,
	sleep func(time.Duration),
) (bool, error) {
	for attempt := 0; attempt < mediaRemoveAttempts; attempt++ {
		err := renameFile(from, to)
		if err == nil {
			return true, nil
		}
		if os.IsNotExist(err) {
			return false, nil
		}
		if attempt == mediaRemoveAttempts-1 {
			return false, err
		}
		sleep(mediaRemoveRetryDelay)
	}
	return false, errors.New("媒体文件重命名重试异常结束")
}

func removeMediaFileWithRetry(path string, removeFile func(string) error, sleep func(time.Duration)) error {
	for attempt := 0; attempt < mediaRemoveAttempts; attempt++ {
		err := removeFile(path)
		if err == nil || os.IsNotExist(err) {
			return nil
		}
		if attempt == mediaRemoveAttempts-1 {
			return err
		}
		sleep(mediaRemoveRetryDelay)
	}
	return errors.New("媒体文件删除重试异常结束")
}

func deleteMediaFileThenRecord(
	path string,
	renameFile func(string, string) error,
	removeFile func(string) error,
	sleep func(time.Duration),
	deleteRecord func() error,
) error {
	stagedPath := path + ".deleting"
	staged, err := renameMediaFileWithRetry(path, stagedPath, renameFile, sleep)
	if err != nil {
		return fmt.Errorf("暂存媒体文件: %w", err)
	}
	if err := deleteRecord(); err != nil {
		if staged {
			restored, restoreErr := renameMediaFileWithRetry(stagedPath, path, renameFile, sleep)
			if restoreErr != nil || !restored {
				if restoreErr == nil {
					restoreErr = errors.New("暂存文件不存在")
				}
				return errors.Join(
					fmt.Errorf("删除媒体记录: %w", err),
					fmt.Errorf("恢复媒体文件: %w", restoreErr),
				)
			}
		}
		return fmt.Errorf("删除媒体记录: %w", err)
	}
	if staged {
		if err := removeMediaFileWithRetry(stagedPath, removeFile, sleep); err != nil {
			return fmt.Errorf("清理暂存媒体文件: %w", err)
		}
	}
	return nil
}

func (h *Handler) DeleteMedia(c *gin.Context) {
	id, valid := uintParam(c, "id")
	if !valid {
		fail(c, http.StatusBadRequest, "参数不对")
		return
	}
	var m models.Media
	if failLookup(c, h.DB.First(&m, id).Error, "没找到这个文件") {
		return
	}
	// Base 兜底：文件名是我们自己生成的，但删文件不值得省这一步
	path := filepath.Join(h.Cfg.UploadDir, filepath.Base(m.Filename))
	if err := deleteMediaFileThenRecord(path, os.Rename, os.Remove, time.Sleep, func() error {
		return h.DB.Delete(&m).Error
	}); err != nil {
		fmt.Printf("[media] 删除文件失败 %s: %v\n", path, err)
		fail(c, http.StatusInternalServerError, "删除失败，请稍后重试")
		return
	}
	ok(c, gin.H{"message": "已删除"})
}

/* ---------------- 设置 ---------------- */

func (h *Handler) AdminSettings(c *gin.Context) {
	settings, err := loadSettings(h.DB)
	if err != nil {
		fail(c, http.StatusInternalServerError, "查询失败")
		return
	}
	ok(c, settings)
}

func loadSettings(db *gorm.DB) (map[string]string, error) {
	var rows []models.Setting
	if err := db.Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make(map[string]string, len(rows))
	for _, row := range rows {
		out[row.Key] = row.Value
	}
	return out, nil
}

func (h *Handler) UpdateSettings(c *gin.Context) {
	var in map[string]string
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, http.StatusBadRequest, "参数不对")
		return
	}
	textKeys := map[string]bool{
		"site_title": true, "site_subtitle": true, "site_description": true,
		"author_name": true, "author_bio": true, "footer_note": true,
		"mascot_hint": true, "icp": true, "home_notice_title": true,
		"home_notice_content": true,
	}
	imageKeys := map[string]bool{
		"site_banner": true, "author_avatar": true,
		"mascot_image": true, "default_cover": true,
	}
	var nextMusicPlaylist *musicPlaylist
	if rawPlaylistID, present := in[musicPlaylistSettingKey]; present {
		playlistID, valid := musicID(rawPlaylistID)
		if !valid {
			fail(c, http.StatusBadRequest, "歌单 ID 不正确")
			return
		}
		playlist, err := h.fetchMusicPlaylist(c.Request.Context(), playlistID)
		if err != nil {
			fail(c, http.StatusBadGateway, "无法读取这个网易云歌单")
			return
		}
		in[musicPlaylistSettingKey] = playlistID
		nextMusicPlaylist = &playlist
	}
	err := h.DB.Transaction(func(tx *gorm.DB) error {
		for k, v := range in {
			var value string
			switch {
			case k == musicPlaylistSettingKey:
				value = v
			case textKeys[k]:
				value = clip(v, 4000)
			case imageKeys[k]:
				value = CleanImageURL(v)
			default:
				continue
			}
			if err := tx.Save(&models.Setting{Key: k, Value: value}).Error; err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		fail(c, http.StatusInternalServerError, "保存失败")
		return
	}
	if nextMusicPlaylist != nil {
		h.installMusicPlaylist(*nextMusicPlaylist)
	}
	settings, err := loadSettings(h.DB)
	if err != nil {
		fail(c, http.StatusInternalServerError, "查询失败")
		return
	}
	ok(c, settings)
}
