package models

import "time"

// Base 所有表共用的主键与时间戳。
type Base struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}

type CoverAttribution struct {
	Artist string `json:"artist"`
	URL    string `json:"url,omitempty"`
}

type User struct {
	Base
	Username string `gorm:"size:64;uniqueIndex;not null" json:"username"`
	Password string `gorm:"size:255;not null" json:"-"` // bcrypt，绝不出现在任何响应里
	Nickname string `gorm:"size:64" json:"nickname"`
	Avatar   string `gorm:"size:500" json:"avatar"`
	Bio      string `gorm:"type:text" json:"bio"`
}

type Tag struct {
	Base
	Name  string `gorm:"size:64;uniqueIndex;not null" json:"name"`
	Posts []Post `gorm:"many2many:post_tags" json:"-"`
}

type Post struct {
	Base
	Slug      string     `gorm:"size:255;uniqueIndex;not null" json:"slug"`
	Title     string     `gorm:"size:255;not null" json:"title"`
	Subtitle  string     `gorm:"size:255" json:"subtitle"`
	Excerpt   string     `gorm:"size:500" json:"excerpt"`
	Content   string     `gorm:"type:longtext" json:"content"`
	Cover     string     `gorm:"size:500" json:"cover"`
	Category  string     `gorm:"size:64;index" json:"category"`
	Status    string     `gorm:"size:16;index;default:published" json:"status"` // published | draft
	Pinned    bool       `gorm:"index" json:"pinned"`
	Views     int        `gorm:"default:0" json:"views"`
	WordCount int        `gorm:"default:0" json:"wordCount"`
	Tags      []Tag      `gorm:"many2many:post_tags" json:"tags"`
	Comments  []Comment  `gorm:"constraint:OnDelete:CASCADE" json:"-"`
	Reactions []Reaction `gorm:"constraint:OnDelete:CASCADE" json:"-"`

	// 下面这些不入库，只在响应里拼出来
	ReadingTime      int               `gorm:"-" json:"readingTime"`
	CommentCount     int64             `gorm:"-" json:"commentCount"`
	ReactionMap      map[string]int    `gorm:"-" json:"reactions,omitempty"`
	Snippet          string            `gorm:"-" json:"snippet,omitempty"`
	CoverAttribution *CoverAttribution `gorm:"-" json:"coverAttribution,omitempty"`
}

type Comment struct {
	Base
	PostID   uint   `gorm:"index;not null" json:"postId"`
	Author   string `gorm:"size:64;not null" json:"author"`
	Website  string `gorm:"size:255" json:"website"`
	Content  string `gorm:"type:text;not null" json:"content"`
	Approved bool   `gorm:"default:true;index" json:"approved"`
	// 楼中楼：指向同一篇文章下的另一条评论
	ParentID *uint     `gorm:"index" json:"parentId,omitempty"`
	Replies  []Comment `gorm:"-" json:"replies,omitempty"`
	PostInfo *Post     `gorm:"-" json:"post,omitempty"`
}

type Reaction struct {
	Base
	PostID uint   `gorm:"uniqueIndex:idx_post_kind;not null" json:"postId"`
	Kind   string `gorm:"size:16;uniqueIndex:idx_post_kind;not null" json:"kind"`
	Count  int    `gorm:"default:0" json:"count"`
}

// Moment 碎碎念
type Moment struct {
	Base
	Content  string `gorm:"type:text;not null" json:"content"`
	Images   string `gorm:"type:text" json:"-"` // 换行分隔存储
	Mood     string `gorm:"size:16" json:"mood"`
	Location string `gorm:"size:64" json:"location"`

	ImageList []string `gorm:"-" json:"images"`
}

// CollectionItem 在追的东西：番剧 / 漫画 / 游戏 / 书
type CollectionItem struct {
	Base
	Kind      string `gorm:"size:16;index;not null" json:"kind"` // anime|manga|game|book
	Title     string `gorm:"size:255;not null" json:"title"`
	Subtitle  string `gorm:"size:255" json:"subtitle"`
	Cover     string `gorm:"size:500" json:"cover"`
	Status    string `gorm:"size:16;index;not null" json:"status"` // watching|done|planned|dropped
	Rating    int    `gorm:"default:0" json:"rating"`              // 0-10
	Progress  string `gorm:"size:64" json:"progress"`
	Comment   string `gorm:"type:text" json:"comment"`
	Link      string `gorm:"size:500" json:"link"`
	BangumiID int    `gorm:"default:0" json:"bangumiId"`
	Pinned    bool   `json:"pinned"`
	Sort      int    `gorm:"default:0" json:"sort"`
}

type Link struct {
	Base
	Name   string `gorm:"size:64;not null" json:"name"`
	URL    string `gorm:"size:500;not null" json:"url"`
	Avatar string `gorm:"size:500" json:"avatar"`
	Note   string `gorm:"size:255" json:"note"`
	Sort   int    `gorm:"default:0;index" json:"sort"`
}

type Media struct {
	Base
	Filename string `gorm:"size:255;uniqueIndex;not null" json:"filename"`
	Original string `gorm:"size:255" json:"original"`
	Mime     string `gorm:"size:64" json:"mime"`
	Bytes    int64  `json:"bytes"`

	URL string `gorm:"-" json:"url"`
}

// Track 音乐播放列表的一首曲子
type Track struct {
	Base
	Title    string `gorm:"size:255;not null" json:"title"`
	Artist   string `gorm:"size:255" json:"artist"`
	Album    string `gorm:"size:255" json:"album"`
	Cover    string `gorm:"size:500" json:"cover"`
	Src      string `gorm:"size:1000;not null" json:"src"`
	Duration int    `gorm:"default:0" json:"duration"` // 秒，0 表示未知
	Sort     int    `gorm:"default:0;index" json:"sort"`
	Plays    int    `gorm:"default:0" json:"plays"`
}

type Setting struct {
	Key   string `gorm:"primaryKey;size:64" json:"key"`
	Value string `gorm:"type:text" json:"value"`
}

type Activity struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	Type      string    `gorm:"size:16;index;not null" json:"type"` // view|comment|react|moment
	PostID    *uint     `gorm:"index" json:"postId,omitempty"`
	Meta      string    `gorm:"size:255" json:"meta"`
	CreatedAt time.Time `gorm:"index" json:"createdAt"`

	Title string `gorm:"-" json:"title,omitempty"`
	Slug  string `gorm:"-" json:"slug,omitempty"`
}

// ReactionKinds 允许的表情，超出这个集合的一律拒绝。
var ReactionKinds = []string{"👏", "❤️", "🤯", "🔥", "🤔"}

func IsReactionKind(k string) bool {
	for _, v := range ReactionKinds {
		if v == k {
			return true
		}
	}
	return false
}

var (
	CollectionKinds    = map[string]string{"anime": "番剧", "manga": "漫画", "game": "游戏", "book": "书"}
	CollectionStatuses = map[string]string{"watching": "在看", "done": "看完了", "planned": "想看", "dropped": "弃了"}
)
