package database

import (
	"fmt"
	"log"
	"regexp"
	"strings"
	"time"

	"buchuo/server/internal/config"
	"buchuo/server/internal/models"
)

var nonSlug = regexp.MustCompile(`[^\p{Han}\w-]+`)

// Slugify 中文直接保留（URL 会自动编码），其余归一成短横线。
func Slugify(s string) string {
	s = strings.ToLower(strings.TrimSpace(s))
	s = nonSlug.ReplaceAllString(s, "-")
	s = strings.Trim(s, "-")
	if s == "" {
		s = fmt.Sprintf("post-%d", time.Now().UnixMilli())
	}
	return s
}

var cjk = regexp.MustCompile(`\p{Han}`)
var words = regexp.MustCompile(`[a-zA-Z0-9]+`)
var codeBlock = regexp.MustCompile("(?s)```.*?```")

// CountWords 中文按字算，英文按词算，代码块不计入。
func CountWords(md string) int {
	t := codeBlock.ReplaceAllString(md, "")
	return len(cjk.FindAllString(t, -1)) + len(words.FindAllString(t, -1))
}

func ReadingTime(wordCount int) int {
	m := wordCount / 400
	if m < 1 {
		return 1
	}
	return m
}

func Seed(cfg *config.Config) error {
	if err := seedUser(cfg); err != nil {
		return err
	}
	seedSettings()
	seedPosts()
	seedExtras()
	return nil
}

func seedUser(cfg *config.Config) error {
	var n int64
	if err := DB.Model(&models.User{}).Count(&n).Error; err != nil {
		return fmt.Errorf("检查管理员账号: %w", err)
	}
	if n > 0 {
		return nil
	}
	password, err := HashPassword(cfg.AdminPass)
	if err != nil {
		return fmt.Errorf("管理员密码不符合 bcrypt 要求: %w", err)
	}
	if err := DB.Create(&models.User{
		Username: cfg.AdminUser,
		Password: password,
		Nickname: "不辍",
		Bio:      "白天写代码，晚上写字。信奉「日拱一卒，功不唐捐」。",
	}).Error; err != nil {
		return fmt.Errorf("创建管理员账号: %w", err)
	}
	log.Printf("[seed] 已创建管理员 %s（请尽快修改密码）", cfg.AdminUser)
	return nil
}

func seedSettings() {
	if GetSetting("site_title", "") != "" {
		return
	}
	defaults := map[string]string{
		"site_title":       "不辍",
		"site_subtitle":    "A PERSONAL JOURNAL",
		"site_description": "一个人的杂志：记录代码、二次元与生活的边角料。",
		"author_name":      "不辍",
		"author_bio":       "你好，我是不辍。\n\n白天写代码，晚上写字。这里是我的自留地，存放一些还没想清楚但舍不得丢掉的念头。",
		"footer_note":      "Vue 3 + Go + MySQL 手搓，蓝金液态玻璃。",
		"site_banner":      "",
		"author_avatar":    "",
		"mascot_image":     "",
		"mascot_hint":      "欢迎来到我的小站～",
		"default_cover":    "",
		"icp":              "",
	}
	for k, v := range defaults {
		SetSetting(k, v)
	}
}

type seedPost struct {
	Title    string
	Subtitle string
	Category string
	Tags     []string
	Content  string
}

func seedPosts() {
	var n int64
	DB.Model(&models.Post{}).Count(&n)
	if n > 0 {
		return
	}

	samples := []seedPost{
		{
			Title:    "为什么我又一次重写了自己的博客",
			Subtitle: "从零依赖的 Node 单体，搬到 Vue + Go + MySQL",
			Category: "技术",
			Tags:     []string{"Go", "Vue", "重构"},
			Content: `上一版博客是纯 Node 内置模块写的，零依赖，连 Markdown 解析器都是手搓的。
那一版让我彻底摸清了 HTTP、缓存协商、压缩协商这些平时被框架挡住的东西。

但它也有代价。

## 手搓的边界在哪

手写路由、手写多段表单解析、手写全文索引——这些东西写一遍很值，
写第二遍就是在浪费生命。真正的业务价值不在这里。

## 这一版的取舍

- **后端 Go + Gin + GORM**：编译成单个二进制，部署就是扔上去跑
- **前端 Vue 3 + Vite**：组件化之后，加一个页面是十分钟的事
- **数据库 MySQL**：全文索引用 ngram 分词器，中文检索开箱即用

` + "```go" + `
r := gin.Default()
r.GET("/api/posts", h.ListPosts)
` + "```" + `

该造的轮子造过了，该用的库就大方地用。

## 液态玻璃

这一版的视觉主题是蓝金配色的液态玻璃：半透明、模糊背景、边缘一圈微光。
配合二次元的插画留白，看久了也不累。`,
		},
		{
			Title:    "把 MySQL 全文索引用在中文上",
			Subtitle: "ngram 分词器的正确打开方式",
			Category: "技术",
			Tags:     []string{"MySQL", "搜索"},
			Content: `MySQL 默认的全文索引对中文基本无效——它按空格切词，
而中文没有空格，整段话会被当成一个词。

## ngram 解决了什么

MySQL 5.7 之后内置了 ngram 分词器，把连续的 N 个字切成一个词元。
默认 ` + "`ngram_token_size = 2`" + `，也就是二元组。

` + "```sql" + `
ALTER TABLE posts ADD FULLTEXT INDEX ft_posts (title, content) WITH PARSER ngram;
` + "```" + `

## 查询要用布尔模式

` + "```sql" + `
SELECT * FROM posts
WHERE MATCH(title, content) AGAINST('液态玻璃' IN BOOLEAN MODE);
` + "```" + `

有个坑：查询词长度小于 ngram_token_size 时匹配不到，
所以单字搜索仍然要回退到 LIKE。

## 排序

` + "`MATCH ... AGAINST`" + ` 在 SELECT 里会返回相关度分数，可以直接拿来排序，
比 ` + "`ORDER BY created_at`" + ` 有意义得多。`,
		},
		{
			Title:    "这一季追的番",
			Subtitle: "以及我为什么给它们打这个分",
			Category: "二次元",
			Tags:     []string{"番剧", "碎碎念"},
			Content: `每季度都会立一个「这次一定看完」的 flag，然后每季度都倒。

## 评分标准

我给番剧打分只看一件事：**它有没有在某个瞬间让我停下来**。

停下来可能是因为一个分镜，一句台词，或者一段配乐。
技术上再精良，如果全程没让我停过，那就是七分。

## 关于「催泪」

刻意催泪的作品我一般会扣分。
情绪应该是叙事的结果，而不是目的。

真正打动人的段落往往很克制——它只是把事实摆在那里，
剩下的交给观众。`,
		},
		{
			Title:    "一杯手冲的十五分钟",
			Subtitle: "关于把注意力交给一件小事",
			Category: "随笔",
			Tags:     []string{"生活", "咖啡"},
			Content: `我固执地保留着手冲的习惯，哪怕挂耳更快。

## 十五分钟

烧水、称豆、磨粉、折滤纸、闷蒸、注水。
这十五分钟里我什么也做不了，只能盯着水流。

这种「被迫的专注」在今天很奢侈。

## 变量太多

水温、粉水比、研磨度、注水速度——变量多到几乎无法复现。
但也正因为无法复现，每一杯都是新的。

> 效率的反面不是浪费，是从容。`,
		},
	}

	now := time.Now()
	for i, s := range samples {
		tags := ensureTags(s.Tags)
		wc := CountWords(s.Content)
		p := models.Post{
			Slug:      Slugify(s.Title),
			Title:     s.Title,
			Subtitle:  s.Subtitle,
			Excerpt:   AutoExcerpt(s.Content, 90),
			Content:   s.Content,
			Category:  s.Category,
			Status:    "published",
			Pinned:    i == 0,
			Views:     40 + i*37,
			WordCount: wc,
			Tags:      tags,
		}
		p.CreatedAt = now.AddDate(0, 0, -(i*5 + 1))
		p.UpdatedAt = p.CreatedAt
		if err := DB.Create(&p).Error; err != nil {
			log.Printf("[seed] 写入示例文章失败: %v", err)
		}
	}
	log.Printf("[seed] 已写入 %d 篇示例文章", len(samples))
}

func ensureTags(names []string) []models.Tag {
	out := make([]models.Tag, 0, len(names))
	for _, n := range names {
		var t models.Tag
		if err := DB.Where("name = ?", n).First(&t).Error; err != nil {
			t = models.Tag{Name: n}
			DB.Create(&t)
		}
		out = append(out, t)
	}
	return out
}

var mdNoise = regexp.MustCompile("[#>*_`|\\-\\[\\]()!]")
var spaces = regexp.MustCompile(`\s+`)

// AutoExcerpt 去掉 Markdown 记号后截取前 n 个字符作为摘要。
func AutoExcerpt(md string, n int) string {
	t := codeBlock.ReplaceAllString(md, "")
	t = mdNoise.ReplaceAllString(t, "")
	t = strings.TrimSpace(spaces.ReplaceAllString(t, " "))
	r := []rune(t)
	if len(r) > n {
		return string(r[:n]) + "…"
	}
	return t
}

func seedExtras() {
	var n int64

	DB.Model(&models.Moment{}).Count(&n)
	if n == 0 {
		moments := []models.Moment{
			{Content: "把博客整个搬到了 **Vue + Go**，第一次感受到组件化的快乐。", Mood: "🎉"},
			{Content: "深夜写代码，配一杯冰美式。窗外在下雨。", Mood: "☕"},
			{Content: "MySQL 的 ngram 分词器真香，中文搜索终于不用自己切词了。", Mood: "💡"},
		}
		for i, m := range moments {
			m.CreatedAt = time.Now().Add(-time.Duration(i*7) * time.Hour)
			m.UpdatedAt = m.CreatedAt
			DB.Create(&m)
		}
	}

	DB.Model(&models.CollectionItem{}).Count(&n)
	if n == 0 {
		items := []models.CollectionItem{
			{Kind: "anime", Title: "孤独摇滚！", Subtitle: "ぼっち・ざ・ろっく!", Status: "done", Rating: 10,
				Progress: "12/12 话", Comment: "后藤一里就是我本人。演出密度高得离谱。", Pinned: true},
			{Kind: "anime", Title: "葬送的芙莉莲", Subtitle: "葬送のフリーレン", Status: "watching", Rating: 9,
				Progress: "18/28 话", Comment: "把「时间」这个主题处理得非常克制。"},
			{Kind: "game", Title: "塞尔达传说 王国之泪", Status: "done", Rating: 9,
				Progress: "主线通关", Comment: "究极手把物理引擎玩成了乐高。"},
			{Kind: "book", Title: "献给阿尔吉侬的花束", Status: "planned",
				Comment: "被推荐了很多次，一直没开始。"},
			{Kind: "manga", Title: "药屋少女的呢喃", Status: "watching", Rating: 8, Progress: "第 9 卷"},
		}
		for _, it := range items {
			DB.Create(&it)
		}
	}

	DB.Model(&models.Link{}).Count(&n)
	if n == 0 {
		for _, l := range []models.Link{
			{Name: "Vue.js", URL: "https://cn.vuejs.org", Note: "渐进式 JavaScript 框架", Sort: 30},
			{Name: "Go 官网", URL: "https://go.dev", Note: "编译型语言，部署省心", Sort: 20},
			{Name: "Bangumi", URL: "https://bgm.tv", Note: "番剧管理与评分", Sort: 10},
		} {
			DB.Create(&l)
		}
	}

	// 音乐：SoundHelix 的示例曲目是作者公开供演示使用的，
	// 拿来当种子数据，保证播放器一装上就有东西可放。
	DB.Model(&models.Track{}).Count(&n)
	if n == 0 {
		for i, t := range []models.Track{
			{Title: "Sunrise Drive", Artist: "SoundHelix", Album: "Demo Set",
				Src: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3", Sort: 30},
			{Title: "Blue Hour", Artist: "SoundHelix", Album: "Demo Set",
				Src: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3", Sort: 20},
			{Title: "Late Night Code", Artist: "SoundHelix", Album: "Demo Set",
				Src: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3", Sort: 10},
		} {
			_ = i
			DB.Create(&t)
		}
	}
}
