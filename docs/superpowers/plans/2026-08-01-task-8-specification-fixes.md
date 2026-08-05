# Task 8 Specification Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the Task 8 security, consistency, static-serving, responsive-audit, and build-output regressions without weakening Task 7 behavior.

**Architecture:** Keep the existing Gin/GORM/Vue structure. Add small error-returning helpers where filesystem/database compensation or validation needs direct tests, keep admin writes atomic where they span records, and move responsive coverage into finite route/viewport matrices while leaving mutation workflows separate.

**Tech Stack:** Go 1.24, Gin, GORM/MySQL dry-run tests, Vue 3, Vite 8, Vitest, Playwright contract tests, Python unittest.

---

### Task 1: Password and seed safety

**Files:**
- Modify: `server/internal/database/database.go`
- Modify: `server/internal/database/seed.go`
- Create: `server/internal/database/seed_test.go`
- Modify: `server/internal/handlers/admin.go`
- Create: `server/internal/handlers/admin_http_test.go`

- [ ] Add tests proving seed logs omit `AdminPass`, 73-byte hashes return `bcrypt.ErrPasswordTooLong`, ChangePassword returns 400 for 73 bytes, and update failures return a generic 500.
- [ ] Run `go test ./internal/database ./internal/handlers -run 'Seed|Password' -count=1` and retain the expected failing output.
- [ ] Introduce `HashPassword(password string) (string, error)`, make `Seed`/`seedUser` return errors, log only the username, and check the ChangePassword update result.
- [ ] Re-run the focused command and require PASS.

### Task 2: Public comments and post status validation

**Files:**
- Modify: `server/internal/handlers/modules.go`
- Modify: `server/internal/handlers/admin.go`
- Modify: `server/internal/handlers/admin_http_test.go`

- [ ] Add handler tests proving a draft slug returns 404, malformed create/update statuses return 400, missing create status becomes draft, and missing update status preserves the existing valid status.
- [ ] Run `go test ./internal/handlers -run 'ListComments|PostStatus' -count=1` and observe behavior failures.
- [ ] Add `status = published` to ListComments and make `normalizePost` return a validation error for non-empty values outside `draft|published`, defaulting only a new missing status to draft.
- [ ] Re-run the focused tests and require PASS.

### Task 3: Media compensation

**Files:**
- Modify: `server/internal/handlers/admin.go`
- Modify: `server/internal/handlers/media_delete_test.go`
- Modify: `server/internal/handlers/admin_http_test.go`

- [ ] Add a multipart upload test proving DB Create failure returns 500 and removes the written file; add real-file deletion tests proving DB failure restores the original bytes and bounded retry/NotExist behavior remains.
- [ ] Run `go test ./internal/handlers -run 'Upload|Media' -count=1` and observe the leaked-file and missing-file failures.
- [ ] Check media Create errors and remove the just-written file. Stage deletion by renaming in the upload directory, restore on DB failure, and remove the staged file with the existing bounded retry policy after DB success.
- [ ] Re-run the focused tests and require PASS.

### Task 4: Root static files

**Files:**
- Modify: `server/main.go`
- Modify: `server/main_test.go`

- [ ] Add httptest coverage for exact SVG bodies and SVG content types at `/favicon.svg` and `/icons.svg`, plus JSON/404 behavior for `/api/*` and non-SPA behavior for `/uploads/*`.
- [ ] Run `go test . -run 'FrontendStatic' -count=1` and observe missing helper/routes.
- [ ] Extract `mountFrontend`, register both root files before `NoRoute`, and guard API/upload prefixes from SPA fallback.
- [ ] Re-run the focused test and require PASS.

### Task 5: Admin mutation errors and atomic post deletion

**Files:**
- Modify: `server/internal/handlers/admin.go`
- Modify: `server/internal/handlers/admin_http_test.go`

- [ ] Add representative Gin/GORM callback tests for create/save/delete/settings failures and a SQL/transaction contract for compound post deletion.
- [ ] Run `go test ./internal/handlers -run 'AdminMutation|DeletePost' -count=1` and observe false success responses.
- [ ] Propagate every GORM mutation result in admin handlers, distinguish record-not-found from DB failures, make tag syncing return errors, transact compound post writes/deletion, and transact settings updates.
- [ ] Re-run focused tests and require PASS.

### Task 6: Responsive audit matrices

**Files:**
- Modify: `web/tests/e2e-smoke.mjs`
- Modify: `web/tests/e2e-smoke-contract.test.js`
- Modify: `web/tests/test_e2e_smoke.py`

- [ ] Add contract tests requiring exactly the five widths and every public/admin route in finite audit matrices, per-case screenshots, strict full-page audits, and separate functional-flow sections.
- [ ] Run `npm test -- tests/e2e-smoke-contract.test.js` and `python -m unittest tests.test_e2e_smoke` and observe the home-only contract failure.
- [ ] Add `VIEWPORTS`, public/login/admin matrices, and `auditRouteMatrix`; run matrices in authenticated state where required while leaving player persistence and mutation workflows intact.
- [ ] Re-run contract/Python tests plus `node --check tests/e2e-smoke.mjs` and require PASS.

### Task 7: Bounded build cleanup and scaffold metadata

**Files:**
- Create: `web/scripts/clean-public.mjs`
- Create: `web/tests/clean-public.test.js`
- Modify: `web/tests/vite-config.test.js`
- Modify: `web/package.json`
- Modify: `web/index.html`
- Modify: `README.md`
- Modify: `web/README.md`

- [ ] Add tests that a sentinel under the derived sibling `server/public` is removed while `server/uploads` is untouched, package scripts invoke cleanup before build, and index metadata uses `zh-CN` plus the Chinese blog title.
- [ ] Run `npm test -- tests/clean-public.test.js tests/vite-config.test.js` and observe missing cleanup/metadata failures.
- [ ] Implement a no-argument CLI whose target is derived and validated as the sibling `server/public`, using bounded recursive removal retries; wire `prebuild`, document ownership, and update index metadata.
- [ ] Re-run focused tests, then build twice with a sentinel inserted between builds and require it to disappear.

### Task 8: Full verification

**Files:**
- Verify all changed files; do not read `server/.env`, initialize Git, commit, or run privileged full E2E.

- [ ] Run `npm test`, `npm run build`, `go test ./...`, `go vet ./...`, `python -m unittest tests.test_e2e_smoke`, and `node --check tests/e2e-smoke.mjs`.
- [ ] Confirm Task 7 contracts remain: media retries and NotExist, upload-directory empty gate, strict overflow/44px/elementFromPoint/scroll checks, cross-route Pinia player flow, and PostEditor sticky rail.
- [ ] Report RED/GREEN evidence, exact command results, changed files, and any concern without claiming privileged E2E coverage.
