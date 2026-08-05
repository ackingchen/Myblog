package handlers

import (
	"net/http"
	"runtime"
	"time"

	"buchuo/server/internal/models"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

var startedAt = time.Now()

func startOfDay(t time.Time) time.Time {
	year, month, day := t.Date()
	return time.Date(year, month, day, 0, 0, 0, 0, t.Location())
}

type dashboardWindow struct {
	today     time.Time
	tomorrow  time.Time
	since     time.Time
	weekStart time.Time
}

func newDashboardWindow(now time.Time) dashboardWindow {
	today := startOfDay(now)
	return dashboardWindow{
		today:     today,
		tomorrow:  today.AddDate(0, 0, 1),
		since:     today.AddDate(0, 0, -13),
		weekStart: today.AddDate(0, 0, -6),
	}
}

func activityWindowScope(start, end time.Time) func(*gorm.DB) *gorm.DB {
	return func(db *gorm.DB) *gorm.DB {
		return db.Where("created_at >= ? AND created_at < ?", start, end)
	}
}

// Dashboard GET /api/admin/dashboard
func (h *Handler) Dashboard(c *gin.Context) {
	now := time.Now().In(time.Local)
	window := newDashboardWindow(now)
	today, tomorrow := window.today, window.tomorrow
	since, weekStart := window.since, window.weekStart

	type dayRow struct {
		Day  string
		Kind string
		N    int64
	}
	var rows []dayRow
	h.DB.Model(&models.Activity{}).
		Scopes(activityWindowScope(since, tomorrow)).
		Select("DATE(created_at) as day, type as kind, COUNT(*) as n").
		Group("day, kind").Scan(&rows)

	// 先把 14 天的槽位铺好，再往里填，保证没有数据的日子也出现在图表上
	series := make([]gin.H, 0, 14)
	index := map[string]int{}
	for i := 0; i < 14; i++ {
		d := since.AddDate(0, 0, i).Format("2006-01-02")
		index[d] = i
		series = append(series, gin.H{"day": d, "views": 0, "comments": 0, "reacts": 0})
	}
	for _, r := range rows {
		day := r.Day
		if len(day) > 10 {
			day = day[:10]
		}
		i, found := index[day]
		if !found {
			continue
		}
		switch r.Kind {
		case "view":
			series[i]["views"] = r.N
		case "comment":
			series[i]["comments"] = r.N
		case "react":
			series[i]["reacts"] = r.N
		}
	}

	var todayViews, weekViews int64
	h.DB.Model(&models.Activity{}).
		Scopes(activityWindowScope(today, tomorrow)).
		Where("type = 'view'").Count(&todayViews)
	h.DB.Model(&models.Activity{}).
		Scopes(activityWindowScope(weekStart, tomorrow)).
		Where("type = 'view'").Count(&weekViews)

	// 24 小时分布
	type hourRow struct {
		H int
		N int64
	}
	var hours []hourRow
	h.DB.Model(&models.Activity{}).
		Scopes(activityWindowScope(today, tomorrow)).
		Select("HOUR(created_at) as h, COUNT(*) as n").
		Where("type = 'view'").
		Group("h").Scan(&hours)
	hourly := make([]gin.H, 24)
	for i := 0; i < 24; i++ {
		hourly[i] = gin.H{"hour": i, "n": 0}
	}
	for _, r := range hours {
		if r.H >= 0 && r.H < 24 {
			hourly[r.H]["n"] = r.N
		}
	}

	var top []models.Post
	h.DB.Select("id, slug, title, views, category").
		Where("status = 'published'").Order("views DESC").Limit(8).Find(&top)

	var recent []models.Activity
	h.DB.Order("id DESC").Limit(24).Find(&recent)
	// 把文章标题补进动态流
	ids := []uint{}
	for _, a := range recent {
		if a.PostID != nil {
			ids = append(ids, *a.PostID)
		}
	}
	if len(ids) > 0 {
		var posts []models.Post
		h.DB.Select("id, title, slug").Where("id IN ?", ids).Find(&posts)
		byID := map[uint]models.Post{}
		for _, p := range posts {
			byID[p.ID] = p
		}
		for i := range recent {
			if recent[i].PostID != nil {
				if p, found := byID[*recent[i].PostID]; found {
					recent[i].Title, recent[i].Slug = p.Title, p.Slug
				}
			}
		}
	}

	var drafts []models.Post
	h.DB.Select("id, slug, title, updated_at").
		Where("status = 'draft'").Order("updated_at DESC").Limit(5).Find(&drafts)

	var totals struct {
		Posts, Drafts, Comments, Tags, Moments, Collection, Tracks int64
		Views, Words                                               int64
	}
	h.DB.Model(&models.Post{}).Where("status='published'").Count(&totals.Posts)
	h.DB.Model(&models.Post{}).Where("status='draft'").Count(&totals.Drafts)
	h.DB.Model(&models.Comment{}).Count(&totals.Comments)
	h.DB.Model(&models.Tag{}).Count(&totals.Tags)
	h.DB.Model(&models.Moment{}).Count(&totals.Moments)
	h.DB.Model(&models.CollectionItem{}).Count(&totals.Collection)
	h.DB.Model(&models.Track{}).Count(&totals.Tracks)
	var agg struct{ V, W int64 }
	h.DB.Model(&models.Post{}).Select("COALESCE(SUM(views),0) as v, COALESCE(SUM(word_count),0) as w").Scan(&agg)
	totals.Views, totals.Words = agg.V, agg.W

	var reactionTotal struct{ N int64 }
	h.DB.Model(&models.Reaction{}).Select("COALESCE(SUM(count),0) as n").Scan(&reactionTotal)

	ok(c, gin.H{
		"now": now,
		"totals": gin.H{
			"posts": totals.Posts, "drafts": totals.Drafts, "views": totals.Views,
			"comments": totals.Comments, "tags": totals.Tags, "words": totals.Words,
			"moments": totals.Moments, "collection": totals.Collection,
			"tracks": totals.Tracks, "reactions": reactionTotal.N,
		},
		"today":  gin.H{"views": todayViews},
		"week":   weekViews,
		"series": series,
		"hourly": hourly,
		"top":    top,
		"recent": recent,
		"drafts": drafts,
	})
}

// Console GET /api/admin/console 本机专属的运行状况
func (h *Handler) Console(c *gin.Context) {
	var mem runtime.MemStats
	runtime.ReadMemStats(&mem)

	var dbName, version string
	h.DB.Raw("SELECT DATABASE()").Scan(&dbName)
	h.DB.Raw("SELECT VERSION()").Scan(&version)

	type tableRow struct {
		Name  string `json:"name"`
		Rows  int64  `json:"rows"`
		Bytes int64  `json:"bytes"`
	}
	var tables []tableRow
	h.DB.Raw(`SELECT table_name as name, table_rows as ` + "`rows`" + `,
		(data_length + index_length) as bytes
		FROM information_schema.tables WHERE table_schema = DATABASE()
		ORDER BY bytes DESC`).Scan(&tables)

	var totalBytes int64
	for _, t := range tables {
		totalBytes += t.Bytes
	}

	sqlDB, _ := h.DB.DB()
	stats := sqlDB.Stats()

	ok(c, gin.H{
		"runtime": gin.H{
			"go": runtime.Version(), "os": runtime.GOOS + "/" + runtime.GOARCH,
			"goroutines": runtime.NumGoroutine(),
			"allocMB":    mem.Alloc / 1024 / 1024,
			"sysMB":      mem.Sys / 1024 / 1024,
			"uptime":     int(time.Since(startedAt).Seconds()),
		},
		"database": gin.H{
			"name": dbName, "version": version,
			"tables": tables, "totalBytes": totalBytes,
			"openConns": stats.OpenConnections, "inUse": stats.InUse, "idle": stats.Idle,
		},
	})
}

// ConsoleAction POST /api/admin/console/:action 本机专属的维护动作
func (h *Handler) ConsoleAction(c *gin.Context) {
	switch c.Param("action") {
	case "optimize":
		// OPTIMIZE TABLE 会重建表并回收碎片空间
		var names []string
		h.DB.Raw(`SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE()`).Scan(&names)
		done := 0
		for _, n := range names {
			if err := h.DB.Exec("OPTIMIZE TABLE `" + n + "`").Error; err == nil {
				done++
			}
		}
		ok(c, gin.H{"message": "已整理 " + itoa(done) + " 张表"})

	case "prune":
		// 动态表只服务近 14 天的看板，老数据没有保留价值
		cutoff := time.Now().AddDate(0, 0, -60)
		res := h.DB.Where("created_at < ?", cutoff).Delete(&models.Activity{})
		ok(c, gin.H{"message": "清掉 " + itoa(int(res.RowsAffected)) + " 条历史动态"})

	case "tidy":
		res := h.DB.Exec("DELETE FROM tags WHERE id NOT IN (SELECT tag_id FROM post_tags)")
		res2 := h.DB.Exec("DELETE FROM comments WHERE post_id NOT IN (SELECT id FROM posts)")
		ok(c, gin.H{"message": "清掉 " + itoa(int(res.RowsAffected)) + " 个空标签、" +
			itoa(int(res2.RowsAffected)) + " 条孤儿评论"})

	case "reindex":
		h.DB.Exec("ALTER TABLE posts DROP INDEX ft_posts")
		if err := h.DB.Exec("ALTER TABLE posts ADD FULLTEXT INDEX ft_posts (title, content) WITH PARSER ngram").Error; err != nil {
			fail(c, http.StatusInternalServerError, "重建索引失败: "+err.Error())
			return
		}
		ok(c, gin.H{"message": "全文索引已重建"})

	default:
		fail(c, http.StatusNotFound, "没有这个动作")
	}
}

func itoa(n int) string {
	if n == 0 {
		return "0"
	}
	neg := n < 0
	if neg {
		n = -n
	}
	var b [20]byte
	i := len(b)
	for n > 0 {
		i--
		b[i] = byte('0' + n%10)
		n /= 10
	}
	if neg {
		i--
		b[i] = '-'
	}
	return string(b[i:])
}
