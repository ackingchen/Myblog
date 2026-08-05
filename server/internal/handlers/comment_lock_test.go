package handlers

import (
	"context"
	"os"
	"strings"
	"testing"
	"time"

	"buchuo/server/internal/models"

	"gorm.io/driver/mysql"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

type sqlCaptureLogger struct {
	statements []string
}

func (capture *sqlCaptureLogger) LogMode(logger.LogLevel) logger.Interface      { return capture }
func (capture *sqlCaptureLogger) Info(context.Context, string, ...interface{})  {}
func (capture *sqlCaptureLogger) Warn(context.Context, string, ...interface{})  {}
func (capture *sqlCaptureLogger) Error(context.Context, string, ...interface{}) {}
func (capture *sqlCaptureLogger) Trace(_ context.Context, _ time.Time, sql func() (string, int64), _ error) {
	statement, _ := sql()
	capture.statements = append(capture.statements, statement)
}

func TestCommentMutationPostLockUsesForUpdate(t *testing.T) {
	capture := &sqlCaptureLogger{}
	db, err := gorm.Open(mysql.New(mysql.Config{
		DSN:                       "gorm:gorm@tcp(127.0.0.1:3306)/gorm?charset=utf8mb4&parseTime=True&loc=Local",
		SkipInitializeWithVersion: true,
	}), &gorm.Config{
		DryRun:               true,
		DisableAutomaticPing: true,
		Logger:               capture,
	})
	if err != nil {
		t.Fatalf("open dry-run database: %v", err)
	}

	if _, err := lockCommentMutationPost(db, 42); err != nil {
		t.Fatalf("lockCommentMutationPost: %v", err)
	}
	joined := strings.ToUpper(strings.Join(capture.statements, "\n"))
	if !strings.Contains(joined, "FOR UPDATE") {
		t.Fatalf("expected a cross-process row lock, SQL was:\n%s", joined)
	}
}

func TestCommentCreateAndDeleteShareThePostRowLock(t *testing.T) {
	modulesSource, err := os.ReadFile("modules.go")
	if err != nil {
		t.Fatalf("read modules.go: %v", err)
	}
	adminSource, err := os.ReadFile("admin.go")
	if err != nil {
		t.Fatalf("read admin.go: %v", err)
	}

	createSource := string(modulesSource)
	deleteSource := string(adminSource)
	if !strings.Contains(createSource, "h.DB.Transaction(func(tx *gorm.DB)") ||
		!strings.Contains(createSource, "lockCommentMutationPost(tx, p.ID)") {
		t.Fatal("CreateComment must lock its Post row inside a transaction")
	}
	if !strings.Contains(deleteSource, "h.DB.Transaction(func(tx *gorm.DB)") ||
		!strings.Contains(deleteSource, "lockCommentMutationPost(tx, targetRef.PostID)") {
		t.Fatal("DeleteComment must lock the same Post row inside a transaction")
	}
}

func TestValidatedCommentParentRejectsMissingAndCrossPostTargets(t *testing.T) {
	requested := uint(7)

	if _, err := validatedCommentParentID(&requested, 10, nil); err == nil {
		t.Fatal("missing explicit parent must be rejected")
	}
	if _, err := validatedCommentParentID(&requested, 10, &models.Comment{
		Base: models.Base{ID: requested}, PostID: 20,
	}); err == nil {
		t.Fatal("parent from another post must be rejected")
	}

	parentID, err := validatedCommentParentID(&requested, 10, &models.Comment{
		Base: models.Base{ID: requested}, PostID: 10,
	})
	if err != nil || parentID == nil || *parentID != requested {
		t.Fatalf("valid same-post parent = %v, %v", parentID, err)
	}
	parentID, err = validatedCommentParentID(nil, 10, nil)
	if err != nil || parentID != nil {
		t.Fatalf("top-level comment parent = %v, %v", parentID, err)
	}
}
