package handlers

import (
	"errors"
	"io/fs"
	"os"
	"slices"
	"testing"
	"time"
)

func TestDeleteMediaFileThenRecordRetriesStagingBeforeDeletingTheRecord(t *testing.T) {
	sharingViolation := errors.New("file is in use")
	renameCalls := 0
	deleteCalls := 0
	removeCalls := 0
	events := []string{}

	err := deleteMediaFileThenRecord(
		"uploads/preview.png",
		func(from, to string) error {
			renameCalls++
			events = append(events, "stage")
			if renameCalls == 1 {
				return sharingViolation
			}
			return nil
		},
		func(string) error {
			removeCalls++
			events = append(events, "remove-staged")
			return nil
		},
		func(delay time.Duration) {
			if delay <= 0 {
				t.Fatalf("retry delay = %v, want a positive delay", delay)
			}
			events = append(events, "sleep")
		},
		func() error {
			deleteCalls++
			events = append(events, "delete-record")
			return nil
		},
	)

	if err != nil {
		t.Fatalf("deleteMediaFileThenRecord returned %v", err)
	}
	if renameCalls != 2 || deleteCalls != 1 || removeCalls != 1 {
		t.Fatalf("rename calls = %d, record delete calls = %d, remove calls = %d", renameCalls, deleteCalls, removeCalls)
	}
	wantEvents := []string{"stage", "sleep", "stage", "delete-record", "remove-staged"}
	if !slices.Equal(events, wantEvents) {
		t.Fatalf("events = %v, want %v", events, wantEvents)
	}
}

func TestDeleteMediaFileThenRecordKeepsTheRecordAfterPermanentStageFailure(t *testing.T) {
	sharingViolation := errors.New("file remains in use")
	renameCalls := 0
	sleepCalls := 0
	deleteCalls := 0
	removeCalls := 0

	err := deleteMediaFileThenRecord(
		"uploads/preview.png",
		func(string, string) error {
			renameCalls++
			return sharingViolation
		},
		func(string) error { removeCalls++; return nil },
		func(time.Duration) { sleepCalls++ },
		func() error {
			deleteCalls++
			return nil
		},
	)

	if !errors.Is(err, sharingViolation) {
		t.Fatalf("error = %v, want wrapped permanent stage error", err)
	}
	if renameCalls < 2 || renameCalls > 10 {
		t.Fatalf("rename calls = %d, want a short bounded retry", renameCalls)
	}
	if sleepCalls != renameCalls-1 {
		t.Fatalf("sleep calls = %d, want %d", sleepCalls, renameCalls-1)
	}
	if deleteCalls != 0 {
		t.Fatalf("record delete calls = %d, want 0 while the file remains", deleteCalls)
	}
	if removeCalls != 0 {
		t.Fatalf("staged remove calls = %d, want 0 before staging succeeds", removeCalls)
	}
}

func TestDeleteMediaFileThenRecordTreatsNotExistAsIdempotentSuccess(t *testing.T) {
	deleteCalls := 0
	err := deleteMediaFileThenRecord(
		"uploads/already-gone.png",
		func(path, _ string) error {
			return &os.PathError{Op: "rename", Path: path, Err: fs.ErrNotExist}
		},
		func(string) error { t.Fatal("missing source must not create a staged file"); return nil },
		func(time.Duration) { t.Fatal("NotExist must not be retried") },
		func() error {
			deleteCalls++
			return nil
		},
	)

	if err != nil {
		t.Fatalf("deleteMediaFileThenRecord returned %v", err)
	}
	if deleteCalls != 1 {
		t.Fatalf("record delete calls = %d, want 1", deleteCalls)
	}
}

func TestDeleteMediaFileThenRecordPropagatesRecordDeleteFailure(t *testing.T) {
	databaseFailure := errors.New("database delete failed")
	events := []string{}
	err := deleteMediaFileThenRecord(
		"uploads/preview.png",
		func(from, to string) error {
			if len(events) == 0 {
				events = append(events, "stage")
			} else {
				events = append(events, "restore")
			}
			return nil
		},
		func(string) error { t.Fatal("DB failure must not remove the staged file"); return nil },
		func(time.Duration) { t.Fatal("successful rename must not sleep") },
		func() error { events = append(events, "delete-record"); return databaseFailure },
	)

	if !errors.Is(err, databaseFailure) {
		t.Fatalf("error = %v, want wrapped database failure", err)
	}
	wantEvents := []string{"stage", "delete-record", "restore"}
	if !slices.Equal(events, wantEvents) {
		t.Fatalf("events = %v, want %v", events, wantEvents)
	}
}

func TestDeleteMediaFileThenRecordRetriesStagedCleanup(t *testing.T) {
	sharingViolation := errors.New("staged file is briefly busy")
	removeCalls := 0
	sleepCalls := 0
	err := deleteMediaFileThenRecord(
		"uploads/preview.png",
		func(string, string) error { return nil },
		func(string) error {
			removeCalls++
			if removeCalls == 1 {
				return sharingViolation
			}
			return nil
		},
		func(time.Duration) { sleepCalls++ },
		func() error { return nil },
	)

	if err != nil {
		t.Fatalf("deleteMediaFileThenRecord returned %v", err)
	}
	if removeCalls != 2 || sleepCalls != 1 {
		t.Fatalf("remove calls = %d, sleep calls = %d, want 2/1", removeCalls, sleepCalls)
	}
}
