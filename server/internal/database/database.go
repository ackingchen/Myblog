package database

import (
	"database/sql"
	"fmt"
	"log"
	"os"
	"time"

	"buchuo/server/internal/config"
	"buchuo/server/internal/models"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/driver/mysql"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

var DB *gorm.DB

// ensureDatabase 先用不带库名的连接把库建出来，
// 否则 GORM 连接时会直接报 Unknown database。
func ensureDatabase() error {
	raw, err := sql.Open("mysql", config.DSNForServer())
	if err != nil {
		return err
	}
	defer raw.Close()
	name := config.DBName()
	_, err = raw.Exec(fmt.Sprintf(
		"CREATE DATABASE IF NOT EXISTS `%s` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci", name))
	return err
}

func Connect(cfg *config.Config) error {
	if err := ensureDatabase(); err != nil {
		return fmt.Errorf("建库失败: %w", err)
	}

	db, err := gorm.Open(mysql.Open(cfg.DSN), &gorm.Config{
		// 「查不到记录」在这套代码里是正常分支（比如判断标签是否已存在），
		// 不忽略的话启动时会刷一屏 record not found
		Logger: logger.New(log.New(os.Stdout, "", log.LstdFlags), logger.Config{
			SlowThreshold:             300 * time.Millisecond,
			LogLevel:                  logger.Warn,
			IgnoreRecordNotFoundError: true,
			Colorful:                  false,
		}),
	})
	if err != nil {
		return fmt.Errorf("连接数据库失败: %w", err)
	}

	sqlDB, err := db.DB()
	if err != nil {
		return err
	}
	sqlDB.SetMaxOpenConns(25)
	sqlDB.SetMaxIdleConns(10)
	sqlDB.SetConnMaxLifetime(time.Hour)

	DB = db
	return nil
}

func Migrate() error {
	if err := DB.AutoMigrate(
		&models.User{}, &models.Tag{}, &models.Post{}, &models.Comment{},
		&models.Reaction{}, &models.Moment{}, &models.CollectionItem{},
		&models.Link{}, &models.Media{}, &models.Track{},
		&models.Setting{}, &models.Activity{},
	); err != nil {
		return err
	}
	// 全文索引：MySQL 8 的 ngram 分词器能处理中文，
	// AutoMigrate 建不出来，只能自己补一条 DDL。
	if err := ensureFulltextIndex(); err != nil {
		log.Printf("[db] 全文索引创建失败（搜索会退回 LIKE）: %v", err)
	}
	return nil
}

func ensureFulltextIndex() error {
	var n int64
	err := DB.Raw(`SELECT COUNT(*) FROM information_schema.statistics
		WHERE table_schema = DATABASE() AND table_name = 'posts' AND index_name = 'ft_posts'`).
		Scan(&n).Error
	if err != nil {
		return err
	}
	if n > 0 {
		return nil
	}
	return DB.Exec("ALTER TABLE posts ADD FULLTEXT INDEX ft_posts (title, content) WITH PARSER ngram").Error
}

// HasFulltext 供搜索处理器决定用 MATCH 还是 LIKE。
func HasFulltext() bool {
	var n int64
	err := DB.Raw(`SELECT COUNT(*) FROM information_schema.statistics
		WHERE table_schema = DATABASE() AND table_name = 'posts' AND index_name = 'ft_posts'`).
		Scan(&n).Error
	return err == nil && n > 0
}

func GetSetting(key, fallback string) string {
	var s models.Setting
	if err := DB.First(&s, "`key` = ?", key).Error; err != nil {
		return fallback
	}
	return s.Value
}

func SetSetting(key, value string) error {
	return DB.Save(&models.Setting{Key: key, Value: value}).Error
}

func AllSettings() map[string]string {
	var rows []models.Setting
	DB.Find(&rows)
	out := make(map[string]string, len(rows))
	for _, r := range rows {
		out[r.Key] = r.Value
	}
	return out
}

// LogActivity 记一笔动态，供数据台展示。失败只记日志，不影响主流程。
func LogActivity(kind string, postID *uint, meta string) {
	if err := DB.Create(&models.Activity{
		Type: kind, PostID: postID, Meta: meta, CreatedAt: time.Now(),
	}).Error; err != nil {
		log.Printf("[db] 记录动态失败: %v", err)
	}
}

func HashPassword(password string) (string, error) {
	hashed, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return "", err
	}
	return string(hashed), nil
}
