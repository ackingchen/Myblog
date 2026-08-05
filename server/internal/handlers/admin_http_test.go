package handlers

import (
	"bytes"
	"context"
	"database/sql"
	"database/sql/driver"
	"encoding/json"
	"errors"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"

	"buchuo/server/internal/config"
	"buchuo/server/internal/database"
	"buchuo/server/internal/middleware"
	"buchuo/server/internal/models"

	"github.com/gin-gonic/gin"
	"gorm.io/driver/mysql"
	"gorm.io/gorm"
)

const handlerTestDriverName = "buchuo-handler-test"

var registerHandlerTestDriver sync.Once

type handlerTestDriver struct{}

func (handlerTestDriver) Open(string) (driver.Conn, error) {
	return handlerTestConn{}, nil
}

type handlerTestConn struct{}

func (handlerTestConn) Prepare(string) (driver.Stmt, error) { return handlerTestStmt{}, nil }
func (handlerTestConn) Close() error                        { return nil }
func (handlerTestConn) Begin() (driver.Tx, error)           { return handlerTestTx{}, nil }
func (handlerTestConn) BeginTx(context.Context, driver.TxOptions) (driver.Tx, error) {
	return handlerTestTx{}, nil
}
func (handlerTestConn) ExecContext(context.Context, string, []driver.NamedValue) (driver.Result, error) {
	return handlerTestResult{}, nil
}
func (handlerTestConn) QueryContext(context.Context, string, []driver.NamedValue) (driver.Rows, error) {
	return handlerTestRows{}, nil
}

type handlerTestStmt struct{}

func (handlerTestStmt) Close() error                               { return nil }
func (handlerTestStmt) NumInput() int                              { return -1 }
func (handlerTestStmt) Exec([]driver.Value) (driver.Result, error) { return handlerTestResult{}, nil }
func (handlerTestStmt) Query([]driver.Value) (driver.Rows, error)  { return handlerTestRows{}, nil }

type handlerTestTx struct{}

func (handlerTestTx) Commit() error   { return nil }
func (handlerTestTx) Rollback() error { return nil }

type handlerTestResult struct{}

func (handlerTestResult) LastInsertId() (int64, error) { return 0, nil }
func (handlerTestResult) RowsAffected() (int64, error) { return 1, nil }

type handlerTestRows struct{}

func (handlerTestRows) Columns() []string         { return []string{"key", "value"} }
func (handlerTestRows) Close() error              { return nil }
func (handlerTestRows) Next([]driver.Value) error { return io.EOF }

func transactionalHandlerTestDatabase(t *testing.T) *gorm.DB {
	t.Helper()
	registerHandlerTestDriver.Do(func() { sql.Register(handlerTestDriverName, handlerTestDriver{}) })
	connection, err := sql.Open(handlerTestDriverName, "")
	if err != nil {
		t.Fatalf("open handler test connection: %v", err)
	}
	t.Cleanup(func() { _ = connection.Close() })
	db, err := gorm.Open(mysql.New(mysql.Config{
		Conn:                      connection,
		SkipInitializeWithVersion: true,
	}), &gorm.Config{SkipDefaultTransaction: true})
	if err != nil {
		t.Fatalf("open transactional handler test database: %v", err)
	}
	return db
}

func dryRunHandlerDatabase(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(mysql.New(mysql.Config{
		DSN:                       "user:pass@tcp(127.0.0.1:3306)/blog?parseTime=true",
		SkipInitializeWithVersion: true,
	}), &gorm.Config{
		DryRun:                 true,
		DisableAutomaticPing:   true,
		SkipDefaultTransaction: true,
	})
	if err != nil {
		t.Fatalf("open dry-run database: %v", err)
	}
	return db
}

func performHandlerRequest(
	t *testing.T,
	method string,
	target string,
	body string,
	params gin.Params,
	configure func(*gin.Context),
	handle gin.HandlerFunc,
) *httptest.ResponseRecorder {
	t.Helper()
	gin.SetMode(gin.TestMode)
	recorder := httptest.NewRecorder()
	context, _ := gin.CreateTestContext(recorder)
	context.Request = httptest.NewRequest(method, target, strings.NewReader(body))
	context.Request.Header.Set("Content-Type", "application/json")
	context.Params = params
	if configure != nil {
		configure(context)
	}
	handle(context)
	return recorder
}

func populateUserQuery(t *testing.T, db *gorm.DB, currentPassword string) {
	t.Helper()
	hashed, err := database.HashPassword(currentPassword)
	if err != nil {
		t.Fatalf("hash current password: %v", err)
	}
	if err := db.Callback().Query().After("gorm:query").Register("test:populate-user", func(tx *gorm.DB) {
		user, ok := tx.Statement.Dest.(*models.User)
		if !ok {
			return
		}
		*user = models.User{
			Base: models.Base{ID: 1}, Username: "admin", Password: hashed,
		}
	}); err != nil {
		t.Fatalf("register query callback: %v", err)
	}
}

func TestChangePasswordRejectsSeventyThreeBytePassword(t *testing.T) {
	db := dryRunHandlerDatabase(t)
	populateUserQuery(t, db, "current-password")
	handler := &Handler{DB: db, Cfg: &config.Config{}}

	recorder := performHandlerRequest(t, http.MethodPost, "/api/admin/password",
		`{"current":"current-password","next":"`+strings.Repeat("x", 73)+`"}`,
		nil,
		func(context *gin.Context) { context.Set(middleware.CtxUserID, uint(1)) },
		handler.ChangePassword,
	)

	if recorder.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400; body=%s", recorder.Code, recorder.Body.String())
	}
}

func TestChangePasswordReturnsInternalServerErrorWhenUpdateFails(t *testing.T) {
	db := dryRunHandlerDatabase(t)
	populateUserQuery(t, db, "current-password")
	databaseFailure := errors.New("task8 injected password update failure")
	if err := db.Callback().Update().Before("gorm:update").Register("test:fail-password-update", func(tx *gorm.DB) {
		tx.AddError(databaseFailure)
	}); err != nil {
		t.Fatalf("register update callback: %v", err)
	}
	handler := &Handler{DB: db, Cfg: &config.Config{}}

	recorder := performHandlerRequest(t, http.MethodPost, "/api/admin/password",
		`{"current":"current-password","next":"replacement-password"}`,
		nil,
		func(context *gin.Context) { context.Set(middleware.CtxUserID, uint(1)) },
		handler.ChangePassword,
	)

	if recorder.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want 500; body=%s", recorder.Code, recorder.Body.String())
	}
	if strings.Contains(recorder.Body.String(), databaseFailure.Error()) {
		t.Fatalf("response exposed database failure: %s", recorder.Body.String())
	}
}

func TestChangePasswordReturnsInternalServerErrorWhenUserLookupFails(t *testing.T) {
	db := dryRunHandlerDatabase(t)
	lookupFailure := errors.New("task8 injected password user lookup failure")
	if err := db.Callback().Query().Before("gorm:query").Register("test:fail-password-user-query", func(tx *gorm.DB) {
		tx.AddError(lookupFailure)
	}); err != nil {
		t.Fatalf("register query callback: %v", err)
	}
	handler := &Handler{DB: db, Cfg: &config.Config{}}

	recorder := performHandlerRequest(t, http.MethodPost, "/api/admin/password",
		`{"current":"current-password","next":"replacement-password"}`,
		nil,
		func(context *gin.Context) { context.Set(middleware.CtxUserID, uint(1)) },
		handler.ChangePassword,
	)

	if recorder.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want 500; body=%s", recorder.Code, recorder.Body.String())
	}
}

func TestListCommentsDoesNotExposeApprovedCommentsForDraftPost(t *testing.T) {
	db := dryRunHandlerDatabase(t)
	if err := db.Callback().Query().After("gorm:query").Register("test:populate-draft-post", func(tx *gorm.DB) {
		post, ok := tx.Statement.Dest.(*models.Post)
		if !ok {
			return
		}
		*post = models.Post{Base: models.Base{ID: 7}, Slug: "draft-post", Status: "draft"}
	}); err != nil {
		t.Fatalf("register query callback: %v", err)
	}
	handler := &Handler{DB: db, Cfg: &config.Config{}}

	recorder := performHandlerRequest(t, http.MethodGet, "/api/posts/draft-post/comments", "", gin.Params{
		{Key: "slug", Value: "draft-post"},
	}, nil, handler.ListComments)

	if recorder.Code != http.StatusNotFound {
		t.Fatalf("status = %d, want 404; body=%s", recorder.Code, recorder.Body.String())
	}
}

func TestNormalizePostDefaultsMissingCreateStatusToDraft(t *testing.T) {
	handler := &Handler{DB: dryRunHandlerDatabase(t)}
	post := models.Post{}

	handler.normalizePost(postInput{Title: "Safe default", Slug: "safe-default"}, &post, "")

	if post.Status != "draft" {
		t.Fatalf("status = %q, want draft", post.Status)
	}
}

func TestNormalizePostPreservesExistingStatusWhenUpdateOmitsStatus(t *testing.T) {
	handler := &Handler{DB: dryRunHandlerDatabase(t)}
	post := models.Post{
		Base: models.Base{ID: 9}, Title: "Existing", Slug: "existing", Status: "draft",
	}

	handler.normalizePost(postInput{Title: "Existing", Slug: "existing"}, &post, "existing")

	if post.Status != "draft" {
		t.Fatalf("status = %q, want existing draft status", post.Status)
	}
}

func TestNormalizePostPropagatesSlugLookupFailure(t *testing.T) {
	db := dryRunHandlerDatabase(t)
	lookupFailure := errors.New("task8 injected slug lookup failure")
	if err := db.Callback().Query().Before("gorm:query").Register("test:fail-slug-count", func(tx *gorm.DB) {
		tx.AddError(lookupFailure)
	}); err != nil {
		t.Fatalf("register query callback: %v", err)
	}
	handler := &Handler{DB: db}
	post := models.Post{}

	err := handler.normalizePost(postInput{Title: "Slug failure", Status: "draft"}, &post, "")

	if !errors.Is(err, lookupFailure) {
		t.Fatalf("normalizePost error = %v, want wrapped slug lookup failure", err)
	}
}

func TestCreatePostRejectsMalformedStatus(t *testing.T) {
	handler := &Handler{DB: dryRunHandlerDatabase(t), Cfg: &config.Config{}}

	recorder := performHandlerRequest(t, http.MethodPost, "/api/admin/posts",
		`{"title":"Unsafe status","status":"scheduled"}`,
		nil, nil, handler.CreatePost)

	if recorder.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400; body=%s", recorder.Code, recorder.Body.String())
	}
}

func TestUpdatePostRejectsMalformedStatus(t *testing.T) {
	db := dryRunHandlerDatabase(t)
	if err := db.Callback().Query().After("gorm:query").Register("test:populate-post", func(tx *gorm.DB) {
		post, ok := tx.Statement.Dest.(*models.Post)
		if !ok {
			return
		}
		*post = models.Post{
			Base: models.Base{ID: 11}, Title: "Existing", Slug: "existing", Status: "draft",
		}
	}); err != nil {
		t.Fatalf("register query callback: %v", err)
	}
	handler := &Handler{DB: db, Cfg: &config.Config{}}

	recorder := performHandlerRequest(t, http.MethodPut, "/api/admin/posts/11",
		`{"title":"Existing","slug":"existing","status":"scheduled"}`,
		gin.Params{{Key: "id", Value: "11"}}, nil, handler.UpdatePost)

	if recorder.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400; body=%s", recorder.Code, recorder.Body.String())
	}
}

func TestUploadRemovesWrittenFileWhenMediaCreateFails(t *testing.T) {
	db := dryRunHandlerDatabase(t)
	databaseFailure := errors.New("task8 injected media create failure")
	if err := db.Callback().Create().Before("gorm:create").Register("test:fail-media-create", func(tx *gorm.DB) {
		if _, ok := tx.Statement.Dest.(*models.Media); ok {
			tx.AddError(databaseFailure)
		}
	}); err != nil {
		t.Fatalf("register create callback: %v", err)
	}
	uploadDir := t.TempDir()
	handler := &Handler{DB: db, Cfg: &config.Config{UploadDir: uploadDir}}

	var body bytes.Buffer
	writer := multipart.NewWriter(&body)
	part, err := writer.CreateFormFile("file", "task8.png")
	if err != nil {
		t.Fatalf("create multipart file: %v", err)
	}
	if _, err := part.Write(append([]byte("\x89PNG\r\n\x1a\n"), bytes.Repeat([]byte{0}, 32)...)); err != nil {
		t.Fatalf("write multipart file: %v", err)
	}
	if err := writer.Close(); err != nil {
		t.Fatalf("close multipart body: %v", err)
	}

	gin.SetMode(gin.TestMode)
	recorder := httptest.NewRecorder()
	context, _ := gin.CreateTestContext(recorder)
	context.Request = httptest.NewRequest(http.MethodPost, "/api/admin/media", &body)
	context.Request.Header.Set("Content-Type", writer.FormDataContentType())
	handler.Upload(context)

	if recorder.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want 500; body=%s", recorder.Code, recorder.Body.String())
	}
	entries, err := os.ReadDir(uploadDir)
	if err != nil {
		t.Fatalf("read upload directory: %v", err)
	}
	if len(entries) != 0 {
		t.Fatalf("upload directory contains %d files after DB failure, want 0", len(entries))
	}
}

func TestDeleteMediaRestoresExistingFileWhenDatabaseDeleteFails(t *testing.T) {
	db := dryRunHandlerDatabase(t)
	if err := db.Callback().Query().After("gorm:query").Register("test:populate-media", func(tx *gorm.DB) {
		media, ok := tx.Statement.Dest.(*models.Media)
		if !ok {
			return
		}
		*media = models.Media{Base: models.Base{ID: 17}, Filename: "recover.png"}
	}); err != nil {
		t.Fatalf("register query callback: %v", err)
	}
	databaseFailure := errors.New("task8 injected media delete failure")
	if err := db.Callback().Delete().Before("gorm:delete").Register("test:fail-media-delete", func(tx *gorm.DB) {
		tx.AddError(databaseFailure)
	}); err != nil {
		t.Fatalf("register delete callback: %v", err)
	}
	uploadDir := t.TempDir()
	mediaPath := filepath.Join(uploadDir, "recover.png")
	wantBytes := []byte("task8 media bytes")
	if err := os.WriteFile(mediaPath, wantBytes, 0o600); err != nil {
		t.Fatalf("write media fixture: %v", err)
	}
	handler := &Handler{DB: db, Cfg: &config.Config{UploadDir: uploadDir}}

	recorder := performHandlerRequest(t, http.MethodDelete, "/api/admin/media/17", "",
		gin.Params{{Key: "id", Value: "17"}}, nil, handler.DeleteMedia)

	if recorder.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want 500; body=%s", recorder.Code, recorder.Body.String())
	}
	gotBytes, err := os.ReadFile(mediaPath)
	if err != nil {
		t.Fatalf("read restored media file: %v", err)
	}
	if !bytes.Equal(gotBytes, wantBytes) {
		t.Fatalf("restored bytes = %q, want %q", gotBytes, wantBytes)
	}
}

func TestCreateLinkReturnsInternalServerErrorWhenCreateFails(t *testing.T) {
	db := dryRunHandlerDatabase(t)
	if err := db.Callback().Create().Before("gorm:create").Register("test:fail-link-create", func(tx *gorm.DB) {
		tx.AddError(errors.New("task8 injected link create failure"))
	}); err != nil {
		t.Fatalf("register create callback: %v", err)
	}
	handler := &Handler{DB: db, Cfg: &config.Config{}}
	recorder := performHandlerRequest(t, http.MethodPost, "/api/admin/links",
		`{"name":"Task 8","url":"https://example.test"}`,
		nil, nil, handler.CreateLink)

	if recorder.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want 500; body=%s", recorder.Code, recorder.Body.String())
	}
}

func TestUpdateCollectionReturnsInternalServerErrorWhenSaveFails(t *testing.T) {
	db := dryRunHandlerDatabase(t)
	if err := db.Callback().Query().After("gorm:query").Register("test:populate-collection", func(tx *gorm.DB) {
		item, ok := tx.Statement.Dest.(*models.CollectionItem)
		if ok {
			*item = models.CollectionItem{Base: models.Base{ID: 4}, Kind: "anime", Title: "Existing", Status: "watching"}
		}
	}); err != nil {
		t.Fatalf("register query callback: %v", err)
	}
	if err := db.Callback().Update().Before("gorm:update").Register("test:fail-collection-save", func(tx *gorm.DB) {
		tx.AddError(errors.New("task8 injected collection save failure"))
	}); err != nil {
		t.Fatalf("register update callback: %v", err)
	}
	handler := &Handler{DB: db, Cfg: &config.Config{}}
	recorder := performHandlerRequest(t, http.MethodPut, "/api/admin/collection/4",
		`{"kind":"anime","title":"Updated","status":"watching"}`,
		gin.Params{{Key: "id", Value: "4"}}, nil, handler.UpdateCollection)

	if recorder.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want 500; body=%s", recorder.Code, recorder.Body.String())
	}
}

func TestDeleteTrackReturnsInternalServerErrorWhenDeleteFails(t *testing.T) {
	db := dryRunHandlerDatabase(t)
	if err := db.Callback().Delete().Before("gorm:delete").Register("test:fail-track-delete", func(tx *gorm.DB) {
		tx.AddError(errors.New("task8 injected track delete failure"))
	}); err != nil {
		t.Fatalf("register delete callback: %v", err)
	}
	handler := &Handler{DB: db, Cfg: &config.Config{}}
	recorder := performHandlerRequest(t, http.MethodDelete, "/api/admin/tracks/8", "",
		gin.Params{{Key: "id", Value: "8"}}, nil, handler.DeleteTrack)

	if recorder.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want 500; body=%s", recorder.Code, recorder.Body.String())
	}
}

func TestDeleteMomentReturnsNotFoundWhenNoRowIsDeleted(t *testing.T) {
	handler := &Handler{DB: dryRunHandlerDatabase(t), Cfg: &config.Config{}}
	recorder := performHandlerRequest(t, http.MethodDelete, "/api/admin/moments/404", "",
		gin.Params{{Key: "id", Value: "404"}}, nil, handler.DeleteMoment)

	if recorder.Code != http.StatusNotFound {
		t.Fatalf("status = %d, want 404; body=%s", recorder.Code, recorder.Body.String())
	}
}

func TestUpdateSettingsReturnsInternalServerErrorWhenSaveFails(t *testing.T) {
	db := dryRunHandlerDatabase(t)
	if err := db.Callback().Update().Before("gorm:update").Register("test:fail-setting-save", func(tx *gorm.DB) {
		tx.AddError(errors.New("task8 injected setting save failure"))
	}); err != nil {
		t.Fatalf("register update callback: %v", err)
	}
	previousDB := database.DB
	database.DB = db
	t.Cleanup(func() { database.DB = previousDB })
	handler := &Handler{DB: db, Cfg: &config.Config{}}
	recorder := performHandlerRequest(t, http.MethodPut, "/api/admin/settings",
		`{"site_title":"Task 8"}`, nil, nil, handler.UpdateSettings)

	if recorder.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want 500; body=%s", recorder.Code, recorder.Body.String())
	}
}

func TestUpdateSettingsSavesHomeAnnouncementFields(t *testing.T) {
	db := transactionalHandlerTestDatabase(t)
	saved := map[string]string{}
	if err := db.Callback().Update().Before("gorm:update").Register("test:collect-home-announcement-settings", func(tx *gorm.DB) {
		setting, ok := tx.Statement.Dest.(*models.Setting)
		if !ok {
			return
		}
		saved[setting.Key] = setting.Value
	}); err != nil {
		t.Fatalf("register setting collector: %v", err)
	}
	handler := &Handler{DB: db, Cfg: &config.Config{}}
	recorder := performHandlerRequest(t, http.MethodPut, "/api/admin/settings",
		`{"home_notice_title":"维护通知","home_notice_content":"今晚 22:00 至 23:00 更新站点。"}`,
		nil, nil, handler.UpdateSettings)

	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200; body=%s", recorder.Code, recorder.Body.String())
	}
	if saved["home_notice_title"] != "维护通知" {
		t.Fatalf("saved title = %q, want maintenance notice", saved["home_notice_title"])
	}
	if saved["home_notice_content"] != "今晚 22:00 至 23:00 更新站点。" {
		t.Fatalf("saved content = %q, want maintenance text", saved["home_notice_content"])
	}
}

func TestPublicSettingsExposesHomeAnnouncementFields(t *testing.T) {
	db := dryRunHandlerDatabase(t)
	if err := db.Callback().Query().After("gorm:query").Register("test:populate-public-home-announcement-settings", func(tx *gorm.DB) {
		rows, ok := tx.Statement.Dest.(*[]models.Setting)
		if !ok {
			return
		}
		*rows = []models.Setting{
			{Key: "site_title", Value: "不辍"},
			{Key: "home_notice_title", Value: "维护通知"},
			{Key: "home_notice_content", Value: "今晚 22:00 至 23:00 更新站点。"},
			{Key: "admin_token", Value: "must-not-leak"},
		}
	}); err != nil {
		t.Fatalf("register public settings fixture: %v", err)
	}
	previousDB := database.DB
	database.DB = db
	t.Cleanup(func() { database.DB = previousDB })
	handler := &Handler{DB: db, Cfg: &config.Config{}}
	recorder := performHandlerRequest(t, http.MethodGet, "/api/settings", "", nil, nil, handler.PublicSettings)

	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200; body=%s", recorder.Code, recorder.Body.String())
	}
	var payload map[string]string
	if err := json.NewDecoder(recorder.Body).Decode(&payload); err != nil {
		t.Fatalf("decode public settings: %v", err)
	}
	if payload["home_notice_title"] != "维护通知" {
		t.Fatalf("public title = %q, want maintenance notice", payload["home_notice_title"])
	}
	if payload["home_notice_content"] != "今晚 22:00 至 23:00 更新站点。" {
		t.Fatalf("public content = %q, want maintenance text", payload["home_notice_content"])
	}
	if _, exists := payload["admin_token"]; exists {
		t.Fatalf("public settings exposed admin token")
	}
}

func TestDeleteCommentReturnsInternalServerErrorWhenLookupFails(t *testing.T) {
	db := dryRunHandlerDatabase(t)
	if err := db.Callback().Query().Before("gorm:query").Register("test:fail-comment-query", func(tx *gorm.DB) {
		tx.AddError(errors.New("task8 injected comment query failure"))
	}); err != nil {
		t.Fatalf("register query callback: %v", err)
	}
	handler := &Handler{DB: db, Cfg: &config.Config{}}
	recorder := performHandlerRequest(t, http.MethodDelete, "/api/admin/comments/3", "",
		gin.Params{{Key: "id", Value: "3"}}, nil, handler.DeleteComment)

	if recorder.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want 500; body=%s", recorder.Code, recorder.Body.String())
	}
}

func TestUpdatePostReturnsInternalServerErrorWhenLookupFails(t *testing.T) {
	db := dryRunHandlerDatabase(t)
	if err := db.Callback().Query().Before("gorm:query").Register("test:fail-post-query", func(tx *gorm.DB) {
		tx.AddError(errors.New("task8 injected post query failure"))
	}); err != nil {
		t.Fatalf("register query callback: %v", err)
	}
	handler := &Handler{DB: db, Cfg: &config.Config{}}
	recorder := performHandlerRequest(t, http.MethodPut, "/api/admin/posts/3",
		`{"title":"Task 8","status":"draft"}`,
		gin.Params{{Key: "id", Value: "3"}}, nil, handler.UpdatePost)

	if recorder.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want 500; body=%s", recorder.Code, recorder.Body.String())
	}
}
