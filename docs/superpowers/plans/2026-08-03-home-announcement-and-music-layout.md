# 首页公告与播放器布局实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在首页 Hero 右侧上方显示可后台管理的公告，下方保留现有音乐播放器。

**Architecture:** 公告使用现有 Setting KV 表和 `/api/settings`、`/api/admin/settings` 接口，不增加数据库表或新路由。前台由 `HomeAnnouncement.vue` 从 Pinia 的 `site.settings` 读取两个公开字段，`HomeView.vue` 将公告和播放器组织在同一个响应式右侧轨道中。

**Tech Stack:** Vue 3、Pinia、Vitest、Go、GORM。

---

### Task 1: Define announcement settings contract

**Files:**
- Modify: `server/internal/handlers/admin.go`
- Modify: `server/internal/handlers/modules.go`
- Modify: `web/src/utils/adminForms.js`
- Test: `server/internal/handlers/admin_test.go`
- Test: `web/src/utils/adminForms.test.js`

- [ ] **Step 1: Write failing tests**

Add tests proving `home_notice_title` and `home_notice_content` are accepted by the admin setting update path, returned by the public settings path, classified as text settings, and emitted by `buildSettingsPayload()`.

- [ ] **Step 2: Run focused tests to verify they fail**

Run: `npm test -- src/utils/adminForms.test.js` from `web` and `go test ./internal/handlers -run Test.*Settings -count=1 -v` from `server`.

- [ ] **Step 3: Extend the allowlists**

Add `home_notice_title` and `home_notice_content` to the Go admin text keys, the Go public settings response keys, and the frontend text-setting helper whitelist.

- [ ] **Step 4: Run focused tests to verify they pass**

Run the same frontend and Go commands and confirm the new assertions pass.

### Task 2: Render the announcement in the home Hero

**Files:**
- Create: `web/src/components/HomeAnnouncement.vue`
- Modify: `web/src/views/HomeView.vue`
- Test: `web/src/components/HomeAnnouncement.test.js`
- Test: `web/src/views/HomeView.test.js`

- [ ] **Step 1: Write failing component and layout tests**

Add a component test for configured and fallback announcement text. Add a HomeView test asserting the announcement precedes `HomeMusicPanel` in `.home-hero__aside`.

- [ ] **Step 2: Run focused tests to verify they fail**

Run: `npm test -- src/components/HomeAnnouncement.test.js src/views/HomeView.test.js` from `web`.

- [ ] **Step 3: Implement the component and responsive right-side track**

Create `HomeAnnouncement.vue` with `data-home-announcement`, `data-home-announcement-title`, and `data-home-announcement-content`. In `HomeView.vue`, render `<HomeAnnouncement />` before `<HomeMusicPanel />` inside `.home-hero__aside`; make that container a one-column grid with a consistent gap so mobile remains stacked and desktop keeps the two-column hero.

- [ ] **Step 4: Run focused tests to verify they pass**

Run the same Vitest command and confirm the component, placement, and fallback assertions pass.

### Task 3: Expose announcement controls in admin settings

**Files:**
- Modify: `web/src/views/admin/SettingsAdmin.vue`
- Test: existing settings/admin form tests as applicable

- [ ] **Step 1: Add two failing form assertions if no existing payload test covers the rendered settings fields**

Verify the form exposes labeled inputs for announcement title and content and keeps them in the standard settings payload.

- [ ] **Step 2: Add the two text fields**

Add `home_notice_title` and `home_notice_content` to `DEFAULT_SETTINGS` and `textFields`, labelling them “公告标题” and “公告内容”; change the text-key counter from `8 TEXT KEYS` to `10 TEXT KEYS`.

- [ ] **Step 3: Verify the settings page test coverage**

Run the focused Vue test suite and inspect the generated form DOM.

### Task 4: Verify the delivered feature

**Files:**
- Verify only

- [ ] **Step 1: Run complete frontend verification**

Run: `npm test` and `npm run build` from `web`.

- [ ] **Step 2: Run targeted backend verification**

Run: `go test ./internal/handlers -run Test.*Settings -count=1 -v` from `server`.

- [ ] **Step 3: Perform browser visual QA**

Start the local frontend and backend if needed; inspect the home page at desktop and mobile widths. Confirm the announcement occupies the old red-frame area, the player sits immediately below it in the green-frame area, and neither panel overflows or overlaps.

- [ ] **Step 4: Review changed files against the goal**

Confirm no playlist list is reintroduced and no unrelated user changes are removed.
