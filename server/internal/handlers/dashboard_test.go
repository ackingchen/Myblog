package handlers

import (
	"strings"
	"testing"
	"time"

	"buchuo/server/internal/models"

	"gorm.io/driver/mysql"
	"gorm.io/gorm"
)

func TestStartOfDayUsesLocalMidnight(t *testing.T) {
	loc := time.FixedZone("CST", 8*60*60)
	got := startOfDay(time.Date(2026, 7, 27, 7, 30, 0, 0, loc))
	want := time.Date(2026, 7, 27, 0, 0, 0, 0, loc)

	if !got.Equal(want) {
		t.Fatalf("got %v want %v", got, want)
	}
	if got.Location() != loc {
		t.Fatalf("got location %v want %v", got.Location(), loc)
	}
}

func TestDashboardWindowUsesCalendarBoundariesAcrossDST(t *testing.T) {
	loc, err := time.LoadLocation("America/New_York")
	if err != nil {
		t.Fatal(err)
	}
	now := time.Date(2026, 3, 8, 12, 30, 0, 0, loc)

	got := newDashboardWindow(now)
	wantToday := time.Date(2026, 3, 8, 0, 0, 0, 0, loc)
	wantTomorrow := time.Date(2026, 3, 9, 0, 0, 0, 0, loc)

	if !got.today.Equal(wantToday) {
		t.Fatalf("today got %v want %v", got.today, wantToday)
	}
	if !got.tomorrow.Equal(wantTomorrow) {
		t.Fatalf("tomorrow got %v want %v", got.tomorrow, wantTomorrow)
	}
	if got.today.Location() != loc || got.tomorrow.Location() != loc {
		t.Fatalf("window locations got %v/%v want %v", got.today.Location(), got.tomorrow.Location(), loc)
	}
	if got.tomorrow.Sub(got.today) != 23*time.Hour {
		t.Fatalf("DST day length got %v want %v", got.tomorrow.Sub(got.today), 23*time.Hour)
	}
	if want := wantToday.AddDate(0, 0, -13); !got.since.Equal(want) {
		t.Fatalf("since got %v want %v", got.since, want)
	}
	if want := wantToday.AddDate(0, 0, -6); !got.weekStart.Equal(want) {
		t.Fatalf("week start got %v want %v", got.weekStart, want)
	}
}

func TestActivityWindowScopeUsesInclusiveStartAndExclusiveEnd(t *testing.T) {
	db, err := gorm.Open(mysql.New(mysql.Config{
		DSN:                       "user:pass@tcp(127.0.0.1:3306)/blog?parseTime=true",
		SkipInitializeWithVersion: true,
	}), &gorm.Config{DryRun: true, DisableAutomaticPing: true})
	if err != nil {
		t.Fatal(err)
	}
	loc := time.FixedZone("CST", 8*60*60)
	start := time.Date(2026, 7, 27, 0, 0, 0, 0, loc)
	end := start.AddDate(0, 0, 1)

	var rows []models.Activity
	stmt := db.Model(&models.Activity{}).
		Scopes(activityWindowScope(start, end)).
		Find(&rows).Statement

	if sql := stmt.SQL.String(); !strings.Contains(sql, "created_at >= ? AND created_at < ?") {
		t.Fatalf("query %q does not contain the expected half-open window", sql)
	}
	if len(stmt.Vars) != 2 {
		t.Fatalf("query vars got %d want 2", len(stmt.Vars))
	}
	gotStart, startOK := stmt.Vars[0].(time.Time)
	gotEnd, endOK := stmt.Vars[1].(time.Time)
	if !startOK || !gotStart.Equal(start) {
		t.Fatalf("start var got %#v want %v", stmt.Vars[0], start)
	}
	if !endOK || !gotEnd.Equal(end) {
		t.Fatalf("end var got %#v want %v", stmt.Vars[1], end)
	}
}
