package database

import (
	"bytes"
	"errors"
	"log"
	"strings"
	"testing"

	"buchuo/server/internal/config"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/driver/mysql"
	"gorm.io/gorm"
)

func dryRunDatabase(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(mysql.New(mysql.Config{
		DSN:                       "user:pass@tcp(127.0.0.1:3306)/blog?parseTime=true",
		SkipInitializeWithVersion: true,
	}), &gorm.Config{DryRun: true, DisableAutomaticPing: true, SkipDefaultTransaction: true})
	if err != nil {
		t.Fatalf("open dry-run database: %v", err)
	}
	return db
}

func TestSeedUserNeverLogsPlaintextPassword(t *testing.T) {
	previousDB := DB
	DB = dryRunDatabase(t)
	t.Cleanup(func() { DB = previousDB })

	var logs bytes.Buffer
	previousWriter := log.Writer()
	previousFlags := log.Flags()
	previousPrefix := log.Prefix()
	log.SetOutput(&logs)
	log.SetFlags(0)
	log.SetPrefix("")
	t.Cleanup(func() {
		log.SetOutput(previousWriter)
		log.SetFlags(previousFlags)
		log.SetPrefix(previousPrefix)
	})

	password := "task8-plaintext-secret"
	if err := seedUser(&config.Config{AdminUser: "task8-admin", AdminPass: password}); err != nil {
		t.Fatalf("seedUser returned %v", err)
	}

	if strings.Contains(logs.String(), password) {
		t.Fatalf("seed log exposed the configured administrator password: %q", logs.String())
	}
}

func TestHashPasswordRejectsSeventyThreeBytePassword(t *testing.T) {
	_, err := HashPassword(strings.Repeat("x", 73))
	if !errors.Is(err, bcrypt.ErrPasswordTooLong) {
		t.Fatalf("HashPassword error = %v, want bcrypt.ErrPasswordTooLong", err)
	}
}

func TestSeedUserRejectsSeventyThreeBytePasswordWithoutCreatingUser(t *testing.T) {
	previousDB := DB
	DB = dryRunDatabase(t)
	t.Cleanup(func() { DB = previousDB })

	createCalls := 0
	if err := DB.Callback().Create().Before("gorm:create").Register("test:count-user-create", func(tx *gorm.DB) {
		createCalls++
	}); err != nil {
		t.Fatalf("register create callback: %v", err)
	}

	err := seedUser(&config.Config{AdminUser: "task8-admin", AdminPass: strings.Repeat("x", 73)})
	if !errors.Is(err, bcrypt.ErrPasswordTooLong) {
		t.Fatalf("seedUser error = %v, want bcrypt.ErrPasswordTooLong", err)
	}
	if createCalls != 0 {
		t.Fatalf("user create calls = %d, want 0 after password rejection", createCalls)
	}
}
