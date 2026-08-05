package handlers

import (
	"os"
	"slices"
	"strings"
	"testing"

	"buchuo/server/internal/models"
)

func uintPointer(value uint) *uint {
	return &value
}

func TestCommentSubtreeIDsCollectsEveryDescendantWithinThePost(t *testing.T) {
	rows := []models.Comment{
		{Base: models.Base{ID: 1}, PostID: 10},
		{Base: models.Base{ID: 2}, PostID: 10, ParentID: uintPointer(1)},
		{Base: models.Base{ID: 3}, PostID: 10, ParentID: uintPointer(2)},
		{Base: models.Base{ID: 4}, PostID: 10, ParentID: uintPointer(1)},
		{Base: models.Base{ID: 5}, PostID: 20, ParentID: uintPointer(1)},
	}

	tests := []struct {
		name     string
		targetID uint
		want     []uint
	}{
		{name: "root", targetID: 1, want: []uint{1, 2, 3, 4}},
		{name: "middle node", targetID: 2, want: []uint{2, 3}},
		{name: "leaf", targetID: 3, want: []uint{3}},
		{name: "missing from post", targetID: 5, want: nil},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			got := commentSubtreeIDs(test.targetID, 10, rows)
			slices.Sort(got)
			if !slices.Equal(got, test.want) {
				t.Fatalf("commentSubtreeIDs(%d) = %v, want %v", test.targetID, got, test.want)
			}
		})
	}
}

func TestApplyTrackDurationCanBeClearedAndClampsNegativeValues(t *testing.T) {
	tests := []struct {
		name     string
		duration int
		want     int
	}{
		{name: "clear existing duration", duration: 0, want: 0},
		{name: "clamp negative duration", duration: -15, want: 0},
		{name: "keep positive duration", duration: 125, want: 125},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			track := models.Track{Duration: 321}
			handler := &Handler{}
			valid := handler.applyTrack(trackInput{
				Title: "Blue Hour", Src: "/uploads/blue-hour.mp3", Duration: test.duration,
			}, &track)
			if !valid {
				t.Fatal("applyTrack rejected a valid local audio path")
			}
			if track.Duration != test.want {
				t.Fatalf("duration = %d, want %d", track.Duration, test.want)
			}
		})
	}
}

func TestDeletePostUsesOneCheckedTransaction(t *testing.T) {
	sourceBytes, err := os.ReadFile("admin.go")
	if err != nil {
		t.Fatalf("read admin.go: %v", err)
	}
	source := string(sourceBytes)
	start := strings.Index(source, "func (h *Handler) DeletePost")
	end := strings.Index(source[start:], "/* ---------------- 评论管理")
	if start < 0 || end < 0 {
		t.Fatal("could not isolate DeletePost source")
	}
	deletePostSource := source[start : start+end]

	if !strings.Contains(deletePostSource, "h.DB.Transaction(func(tx *gorm.DB) error") {
		t.Fatal("DeletePost must run all related deletes in one GORM transaction")
	}
	for _, operation := range []string{
		`tx.Where("post_id = ?", id).Delete(&models.Comment{}).Error`,
		`tx.Where("post_id = ?", id).Delete(&models.Reaction{}).Error`,
		`tx.Exec("DELETE FROM post_tags WHERE post_id = ?", id).Error`,
		`tx.Delete(&models.Post{}, id).Error`,
		`tx.Exec("DELETE FROM tags WHERE id NOT IN (SELECT tag_id FROM post_tags)").Error`,
	} {
		if !strings.Contains(deletePostSource, operation) {
			t.Fatalf("DeletePost does not check transactional operation %q", operation)
		}
	}
}
