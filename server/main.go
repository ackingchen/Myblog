package main

import (
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"buchuo/server/internal/config"
	"buchuo/server/internal/database"
	"buchuo/server/internal/handlers"
	"buchuo/server/internal/middleware"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
)

func configureGinMode(mode string) {
	if mode == "" {
		mode = gin.ReleaseMode
	}
	gin.SetMode(mode)
}

func mountFrontend(r *gin.Engine, dist string) {
	r.Static("/assets", filepath.Join(dist, "assets"))
	r.StaticFile("/favicon.svg", filepath.Join(dist, "favicon.svg"))
	r.StaticFile("/icons.svg", filepath.Join(dist, "icons.svg"))
	r.NoRoute(func(c *gin.Context) {
		path := c.Request.URL.Path
		if path == "/api" || strings.HasPrefix(path, "/api/") ||
			path == "/uploads" || strings.HasPrefix(path, "/uploads/") {
			c.JSON(http.StatusNotFound, gin.H{"error": "not found"})
			return
		}
		c.File(filepath.Join(dist, "index.html"))
	})
}

func main() {
	cfg := config.Load()
	configureGinMode(os.Getenv("GIN_MODE"))

	if err := database.Connect(cfg); err != nil {
		log.Fatalf("数据库连接失败: %v", err)
	}
	if err := database.Migrate(); err != nil {
		log.Fatalf("迁移失败: %v", err)
	}
	if err := database.Seed(cfg); err != nil {
		log.Fatalf("种子数据初始化失败: %v", err)
	}

	if err := os.MkdirAll(cfg.UploadDir, 0o755); err != nil {
		log.Fatalf("创建上传目录失败: %v", err)
	}

	middleware.StartSweeper()

	r := gin.New()
	r.Use(gin.Logger(), gin.Recovery(), middleware.SecurityHeaders())
	r.MaxMultipartMemory = 8 << 20

	r.Use(cors.New(cors.Config{
		AllowOrigins:     cfg.CORSOrigins,
		AllowMethods:     []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Authorization"},
		ExposeHeaders:    []string{"Content-Length"},
		AllowCredentials: true,
		MaxAge:           12 * time.Hour,
	}))

	h := handlers.New(cfg)

	// 上传的文件直接由 Go 静态提供
	r.Static("/uploads", cfg.UploadDir)

	api := r.Group("/api")
	{
		api.GET("/health", func(c *gin.Context) {
			c.JSON(http.StatusOK, gin.H{"ok": true, "time": time.Now()})
		})

		// ---- 公开读取 ----
		pub := api.Group("")
		pub.Use(middleware.OptionalAuth(cfg))
		{
			pub.GET("/posts", h.ListPosts)
			pub.GET("/posts/random", h.RandomPost)
			pub.GET("/posts/:slug", h.GetPost)
			pub.GET("/posts/:slug/comments", h.ListComments)
			pub.GET("/tags", h.ListTags)
			pub.GET("/archive", h.Archive)
			pub.GET("/stats", h.Stats)
			pub.GET("/moments", h.ListMoments)
			pub.GET("/collection", h.ListCollection)
			pub.GET("/links", h.ListLinks)
			pub.GET("/tracks", h.ListTracks)
			pub.GET("/settings", h.PublicSettings)
		}

		// ---- 公开写入：限流 ----
		api.POST("/posts/:slug/comments",
			middleware.RateLimit("comment", 5, 10*time.Minute), h.CreateComment)
		api.POST("/posts/:slug/react",
			middleware.RateLimit("react", 60, 5*time.Minute), h.React)
		api.POST("/tracks/:id/play", h.PlayTrack)

		// ---- 外部 API 代理 ----
		ext := api.Group("/external")
		ext.Use(middleware.RateLimit("external", 120, time.Minute))
		{
			ext.GET("/hitokoto", h.Hitokoto)
			ext.GET("/bangumi", h.BangumiSearch)
		}

		// ---- 固定网易云歌单代理 ----
		music := api.Group("/music")
		music.Use(middleware.OptionalAuth(cfg), middleware.RateLimit("music", 120, time.Minute))
		{
			music.GET("/playlist", h.MusicPlaylist)
			music.GET("/songs/:id/url", h.MusicSource)
			music.GET("/songs/:id/lyrics", h.MusicLyrics)
		}

		// ---- 登录 ----
		api.POST("/auth/login", middleware.RateLimit("login", 10, 15*time.Minute), h.Login)

		// ---- 后台：全部需要 JWT ----
		admin := api.Group("/admin")
		admin.Use(middleware.Auth(cfg))
		{
			admin.GET("/me", h.Me)
			admin.POST("/password", h.ChangePassword)
			admin.GET("/dashboard", h.Dashboard)

			admin.GET("/posts", h.AdminListPosts)
			admin.GET("/posts/:id", h.AdminGetPost)
			admin.POST("/posts", h.CreatePost)
			admin.PUT("/posts/:id", h.UpdatePost)
			admin.DELETE("/posts/:id", h.DeletePost)

			admin.GET("/comments", h.AdminListComments)
			admin.DELETE("/comments/:id", h.DeleteComment)

			admin.POST("/moments", h.CreateMoment)
			admin.DELETE("/moments/:id", h.DeleteMoment)

			admin.POST("/collection", h.CreateCollection)
			admin.PUT("/collection/:id", h.UpdateCollection)
			admin.DELETE("/collection/:id", h.DeleteCollection)

			admin.POST("/links", h.CreateLink)
			admin.PUT("/links/:id", h.UpdateLink)
			admin.DELETE("/links/:id", h.DeleteLink)

			admin.POST("/tracks", h.CreateTrack)
			admin.PUT("/tracks/:id", h.UpdateTrack)
			admin.DELETE("/tracks/:id", h.DeleteTrack)

			admin.GET("/music/session", h.MusicSession)
			admin.POST("/music/session/qr", middleware.RateLimit("music-login", 12, 10*time.Minute), h.MusicLoginQR)
			admin.GET("/music/session/qr", middleware.RateLimit("music-login-poll", 60, time.Minute), h.MusicLoginQRStatus)
			admin.DELETE("/music/session", h.RemoveMusicSession)

			admin.GET("/media", h.ListMedia)
			admin.POST("/media", middleware.RateLimit("upload", 60, 10*time.Minute), h.Upload)
			admin.DELETE("/media/:id", h.DeleteMedia)

			admin.GET("/settings", h.AdminSettings)
			admin.PUT("/settings", h.UpdateSettings)

			// 控制台：登录之外还要求从本机直连
			console := admin.Group("/console")
			console.Use(middleware.LocalOnly())
			{
				console.GET("", h.Console)
				console.POST("/:action", h.ConsoleAction)
			}
		}
	}

	// 前端构建产物存在就一并托管，单个二进制即可上线
	dist := filepath.Join(".", "public")
	if _, err := os.Stat(filepath.Join(dist, "index.html")); err == nil {
		mountFrontend(r, dist)
		log.Println("[server] 已挂载前端构建产物 ./public")
	}

	addr := ":" + cfg.Port
	log.Printf("\n  ✦ API 已启动  →  http://localhost%s/api/health", addr)
	log.Printf("    前端开发服务器请另开一个终端跑 npm run dev\n")

	srv := &http.Server{
		Addr:              addr,
		Handler:           r,
		ReadHeaderTimeout: 15 * time.Second,
		WriteTimeout:      60 * time.Second,
		IdleTimeout:       90 * time.Second,
	}
	if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		log.Fatalf("服务启动失败: %v", err)
	}
}
