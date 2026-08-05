<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { Icon } from '@iconify/vue'
import chevronDown from '@iconify-icons/lucide/chevron-down.js'
import library from '@iconify-icons/lucide/library.js'
import listMusic from '@iconify-icons/lucide/list-music.js'
import music2 from '@iconify-icons/lucide/music-2.js'
import pencil from '@iconify-icons/lucide/pencil.js'
import plus from '@iconify-icons/lucide/plus.js'
import refreshCw from '@iconify-icons/lucide/refresh-cw.js'
import save from '@iconify-icons/lucide/save.js'
import trash2 from '@iconify-icons/lucide/trash-2.js'
import { api, adminApi } from '@/api'
import { useMutationScope, useRequest } from '@/composables/useRequest'
import { useNoticesStore } from '@/stores/notices'
import { usePlayerStore } from '@/stores/player'
import { buildTrackPayload } from '@/utils/adminForms'
import { formatDuration, formatNumber } from '@/utils/format'
import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
import NcmSessionPanel from '@/components/admin/NcmSessionPanel.vue'
import ModalDialog from '@/components/ModalDialog.vue'
import PageState from '@/components/PageState.vue'

const notices = useNoticesStore()
const player = usePlayerStore()
const editingId = ref(null)
const formError = ref('')
const playlistInput = ref('')
const playlistFormError = ref('')
const deleteOpen = ref(false)
const deleteTarget = ref(null)
const deleteError = ref('')
const form = reactive({ title: '', artist: '', album: '', cover: '', src: '', duration: '', sort: 0 })

const { data, loading, error, run } = useRequest(() => api.tracks(), [])
const {
  data: playlistData,
  loading: playlistLoading,
  error: playlistRequestError,
  run: runPlaylist,
} = useRequest(() => api.musicPlaylist(), null)
const { pending: mutationPending, operation: mutationOperation, run: runMutation } = useMutationScope()
const saving = computed(() => mutationOperation.value === 'save')
const deleting = computed(() => mutationOperation.value === 'delete')
const playlistSwitching = computed(() => mutationOperation.value === 'playlist')
const items = computed(() => Array.isArray(data.value) ? data.value : [])
const currentPlaylist = computed(() => playlistData.value || {})
const playlistTracks = computed(() => Array.isArray(playlistData.value?.tracks) ? playlistData.value.tracks : [])

async function reloadTracks() {
  try { return await run() } catch { return undefined /* PageState owns the request error. */ }
}

async function load() {
  if (mutationPending.value) return undefined
  return reloadTracks()
}

async function loadPlaylist() {
  try {
    const playlist = await runPlaylist()
    if (playlist?.id && !playlistInput.value) playlistInput.value = String(playlist.id)
    return playlist
  } catch {
    return undefined /* PageState owns the request error. */
  }
}

function playlistIDFromInput(raw) {
  const value = String(raw || '').trim()
  if (/^\d+$/.test(value)) return value
  const match = value.match(/(?:[?&#]id=|playlist\/)(\d+)(?:\D|$)/i)
  return match?.[1] || ''
}

async function submitPlaylist() {
  if (mutationPending.value) return
  const playlistID = playlistIDFromInput(playlistInput.value)
  if (!playlistID) {
    playlistFormError.value = '请输入网易云歌单 ID，或粘贴完整歌单链接。'
    return
  }

  playlistFormError.value = ''
  try {
    const result = await runMutation('playlist', async (isCurrent) => {
      await adminApi.updateSettings({ music_playlist_id: playlistID })
      if (!isCurrent()) return undefined
      const playlist = await runPlaylist()
      if (!isCurrent()) return undefined
      player.pause()
      await player.loadTracks(true)
      if (!isCurrent()) return undefined
      return playlist
    })
    if (!result) return
    playlistInput.value = playlistID
    notices.success(`公开歌单已切换为《${result.name || '未命名歌单'}》。`)
  } catch (cause) {
    playlistFormError.value = cause?.message || '歌单切换失败，请稍后重试。'
    notices.error(playlistFormError.value)
  }
}

function resetForm() {
  if (mutationPending.value) return
  Object.assign(form, { title: '', artist: '', album: '', cover: '', src: '', duration: '', sort: 0 })
  editingId.value = null
  formError.value = ''
}

function editTrack(item) {
  if (mutationPending.value) return
  Object.assign(form, {
    title: item.title || '', artist: item.artist || '', album: item.album || '',
    cover: item.cover || '', src: item.src || '', duration: item.duration || '', sort: item.sort || 0,
  })
  editingId.value = item.id
  formError.value = ''
}

async function submitTrack() {
  if (mutationPending.value) return
  const payload = buildTrackPayload(form)
  if (!payload.title || !payload.src) {
    formError.value = '曲名与音频地址不能为空。'
    return
  }

  const currentId = editingId.value
  formError.value = ''
  try {
    const result = await runMutation('save', async () => {
      if (currentId) await adminApi.updateTrack(currentId, payload)
      else await adminApi.createTrack(payload)
      await reloadTracks()
      return true
    })
    if (result === undefined) return
    notices.success(currentId ? '曲目已更新。' : '曲目已加入播放列表。')
    resetForm()
  } catch (cause) {
    formError.value = cause?.message || '曲目保存失败，请稍后重试。'
    notices.error(formError.value)
  }
}

function requestDelete(item) {
  if (mutationPending.value) return
  deleteTarget.value = item
  deleteError.value = ''
  deleteOpen.value = true
}

function closeDelete() {
  if (deleting.value) return
  deleteOpen.value = false
  deleteTarget.value = null
  deleteError.value = ''
}

async function confirmDelete() {
  if (mutationPending.value || !deleteTarget.value) return
  const target = deleteTarget.value
  deleteError.value = ''
  try {
    const result = await runMutation('delete', async () => {
      await adminApi.deleteTrack(target.id)
      await reloadTracks()
      return true
    })
    if (result === undefined) return
    notices.success(`已删除曲目《${target.title || '未命名'}》。`)
    deleteOpen.value = false
    deleteTarget.value = null
    if (editingId.value === target.id) resetForm()
  } catch (cause) {
    deleteError.value = cause?.message || '删除失败，请稍后重试。'
    notices.error(deleteError.value)
  }
}

onMounted(() => {
  load()
  loadPlaylist()
})
</script>

<template>
  <section class="music-admin">
    <AdminPageHeader
      eyebrow="AUDIO CONTROL"
      title="音乐中心"
      :description="currentPlaylist.name ? `首页正在播放《${currentPlaylist.name}》。` : '管理首页公开歌单与本地备用曲库。'"
    />

    <section class="playlist-console glass" data-current-playlist aria-labelledby="public-playlist-title">
      <div class="playlist-console__identity">
        <div class="playlist-console__cover">
          <img v-if="currentPlaylist.cover" :src="currentPlaylist.cover" alt="" loading="lazy">
          <Icon v-else :icon="music2" aria-hidden="true" />
        </div>
        <div class="playlist-console__copy">
          <p class="eyebrow">PUBLIC PLAYLIST</p>
          <h2 id="public-playlist-title">{{ currentPlaylist.name || '公开歌单' }}</h2>
          <p>
            <span>ID {{ currentPlaylist.id || '—' }}</span>
            <span>{{ currentPlaylist.trackCount || playlistTracks.length || 0 }} 首</span>
          </p>
        </div>
        <span class="playlist-console__live"><i aria-hidden="true"></i> 首页生效</span>
      </div>

      <form class="playlist-form" data-form="playlist" :inert="mutationPending || undefined" :aria-busy="playlistSwitching" @submit.prevent="submitPlaylist">
        <div class="field">
          <label for="playlist-source">切换公开歌单</label>
          <div class="playlist-form__control">
            <input
              id="playlist-source"
              v-model="playlistInput"
              name="playlist"
              inputmode="url"
              autocomplete="off"
              placeholder="粘贴网易云歌单链接或输入歌单 ID"
            >
            <button type="submit" class="btn btn-gold" data-action="switch-playlist" :disabled="mutationPending">
              <Icon :icon="save" aria-hidden="true" />
              {{ playlistSwitching ? '切换中…' : '应用歌单' }}
            </button>
          </div>
          <p class="field-note">保存前会验证歌单，成功后首页播放器立即读取新列表。</p>
        </div>
        <p v-if="playlistFormError" class="module-error" role="alert">{{ playlistFormError }}</p>
      </form>

      <div class="playlist-preview__heading">
        <span><Icon :icon="listMusic" aria-hidden="true" /> 当前曲目</span>
        <button
          type="button"
          class="icon-button"
          :disabled="playlistLoading || mutationPending"
          aria-label="刷新公开歌单"
          title="刷新公开歌单"
          @click="loadPlaylist"
        >
          <Icon :icon="refreshCw" aria-hidden="true" :class="{ 'is-spinning': playlistLoading }" />
        </button>
      </div>
      <PageState
        :loading="playlistLoading"
        :error="playlistRequestError"
        :empty="!playlistTracks.length"
        loading-text="正在读取公开歌单…"
        error-title="公开歌单加载失败"
        empty-title="歌单里还没有曲目"
        empty-text="换一个有歌曲的网易云歌单。"
        @retry="loadPlaylist"
      >
        <ol class="playlist-preview">
          <li v-for="(track, index) in playlistTracks" :key="track.id" :data-playlist-track-id="track.id">
            <span class="playlist-preview__index">{{ String(index + 1).padStart(2, '0') }}</span>
            <img v-if="track.cover" :src="track.cover" alt="" loading="lazy">
            <span v-else class="playlist-preview__fallback"><Icon :icon="music2" aria-hidden="true" /></span>
            <span class="playlist-preview__track"><strong>{{ track.title }}</strong><small>{{ track.artist || '未知音乐人' }}<template v-if="track.album"> · {{ track.album }}</template></small></span>
            <time>{{ formatDuration(track.duration) }}</time>
          </li>
        </ol>
      </PageState>
    </section>

    <NcmSessionPanel />

    <details class="local-library">
      <summary>
        <span class="local-library__icon"><Icon :icon="library" aria-hidden="true" /></span>
        <span><strong>本地备用曲库</strong><small>{{ items.length }} 首上传曲目</small></span>
        <Icon :icon="chevronDown" class="local-library__chevron" aria-hidden="true" />
      </summary>

      <div class="local-library__content">
        <form class="track-form" data-form="track" :inert="mutationPending || undefined" :aria-busy="mutationPending" @submit.prevent="submitTrack">
          <header>
            <div><p class="eyebrow">{{ editingId ? 'EDIT TRACK' : 'NEW TRACK' }}</p><h2>{{ editingId ? '编辑本地曲目' : '添加本地曲目' }}</h2></div>
            <button v-if="editingId" type="button" class="btn btn-ghost" :disabled="mutationPending" @click="resetForm">退出编辑</button>
          </header>
          <div class="field">
            <label for="track-title">曲名 *</label>
            <input id="track-title" v-model="form.title" name="title" required maxlength="200">
          </div>
          <div class="field">
            <label for="track-artist">音乐人</label>
            <input id="track-artist" v-model="form.artist" name="artist" maxlength="200">
          </div>
          <div class="field">
            <label for="track-album">专辑</label>
            <input id="track-album" v-model="form.album" name="album" maxlength="200">
          </div>
          <div class="field">
            <label for="track-sort">排序权重</label>
            <input id="track-sort" v-model="form.sort" name="sort" type="number" step="1">
          </div>
          <div class="field track-form__wide">
            <label for="track-cover">封面 URL</label>
            <input id="track-cover" v-model="form.cover" name="cover" inputmode="url">
          </div>
          <div class="field track-form__wide">
            <label for="track-src">音频 URL *</label>
            <input id="track-src" v-model="form.src" name="src" required inputmode="url" placeholder="/uploads/song.flac 或 https://…">
          </div>
          <div class="field">
            <label for="track-duration">时长</label>
            <input id="track-duration" v-model="form.duration" name="duration" inputmode="numeric" placeholder="03:21">
          </div>
          <p v-if="formError" class="module-error track-form__wide" role="alert">{{ formError }}</p>
          <div class="track-form__actions track-form__wide">
            <button type="button" class="btn btn-ghost" :disabled="mutationPending" @click="resetForm">重置</button>
            <button type="submit" class="btn btn-gold" data-action="save-track" :disabled="mutationPending">
              <Icon :icon="editingId ? save : plus" aria-hidden="true" />
              {{ saving ? '保存中…' : editingId ? '保存修改' : '添加曲目' }}
            </button>
          </div>
        </form>

        <section class="track-list" aria-labelledby="track-list-title">
          <header>
            <div><p class="eyebrow">LOCAL LIBRARY</p><h2 id="track-list-title">本地曲目</h2></div>
            <button type="button" class="btn btn-ghost" :disabled="loading || mutationPending" @click="load">
              <Icon :icon="refreshCw" aria-hidden="true" :class="{ 'is-spinning': loading }" />
              {{ loading ? '刷新中…' : '刷新' }}
            </button>
          </header>
          <PageState
            :loading="loading"
            :error="error"
            :empty="!items.length"
            loading-text="正在读取本地曲库…"
            error-title="曲目加载失败"
            empty-title="还没有曲目"
            empty-text="添加第一首上传曲目。"
            @retry="load"
          >
            <div class="track-grid">
              <article v-for="item in items" :key="item.id" class="track-card" :data-track-id="item.id">
                <img v-if="item.cover" :src="item.cover" alt="" loading="lazy">
                <span v-else class="track-card__fallback"><Icon :icon="music2" aria-hidden="true" /></span>
                <div class="track-card__copy">
                  <span class="track-card__index">#{{ item.sort || 0 }}</span>
                  <h3>{{ item.title || '未命名曲目' }}</h3>
                  <p>{{ item.artist || '未知音乐人' }}<span v-if="item.album"> · {{ item.album }}</span></p>
                  <div class="track-card__meta"><span>{{ formatDuration(item.duration) }}</span><span>{{ formatNumber(item.plays, '0') }} 次播放</span></div>
                </div>
                <audio :src="item.src" controls preload="none">浏览器不支持音频播放。</audio>
                <footer>
                  <button type="button" class="btn btn-ghost btn-sm" data-action="edit-track" :disabled="mutationPending" @click="editTrack(item)"><Icon :icon="pencil" aria-hidden="true" /> 编辑</button>
                  <button type="button" class="btn btn-ghost btn-sm" data-action="request-delete-track" :disabled="mutationPending" @click="requestDelete(item)"><Icon :icon="trash2" aria-hidden="true" /> 删除</button>
                </footer>
              </article>
            </div>
          </PageState>
        </section>
      </div>
    </details>

    <ModalDialog
      v-model="deleteOpen"
      :title="`删除曲目《${deleteTarget?.title || '未命名'}》？`"
      :locked="deleting"
      :close-on-backdrop="!deleting"
      :close-on-escape="!deleting"
      @close="closeDelete"
    >
      <p>曲目会从本地备用曲库中移除；媒体库中的音频文件不会被删除。</p>
      <p v-if="deleteError" class="module-error" role="alert">{{ deleteError }}</p>
      <template #footer>
        <button type="button" class="btn btn-ghost" :disabled="deleting" @click="closeDelete">取消</button>
        <button type="button" class="btn btn-danger" data-action="confirm-delete-track" :disabled="deleting" @click="confirmDelete">
          {{ deleting ? '删除中…' : '确认删除' }}
        </button>
      </template>
    </ModalDialog>
  </section>
</template>

<style scoped>
.music-admin { min-width: 0; }
.playlist-console { min-width: 0; margin-bottom: 2rem; padding: 1rem; border-radius: .5rem; }
.playlist-console__identity { display: grid; grid-template-columns: 4.75rem minmax(0, 1fr); align-items: center; gap: .85rem; }
.playlist-console__cover { display: grid; place-items: center; width: 4.75rem; aspect-ratio: 1; overflow: hidden; border: 1px solid var(--line); border-radius: .5rem; background: color-mix(in srgb, var(--blue-100) 60%, var(--paper)); color: var(--blue-500); }
.playlist-console__cover img { width: 100%; height: 100%; object-fit: cover; }
.playlist-console__cover :deep(svg) { width: 1.6rem; height: 1.6rem; }
.playlist-console__copy { min-width: 0; }
.playlist-console__copy .eyebrow { margin: 0 0 .2rem; }
.playlist-console__copy h2 { overflow-wrap: anywhere; font-size: 1.35rem; }
.playlist-console__copy > p:last-child { display: flex; flex-wrap: wrap; gap: .35rem .8rem; margin: .3rem 0 0; color: var(--ink-3); font-family: var(--font-mono); font-size: .75rem; }
.playlist-console__live { display: inline-flex; grid-column: 1 / -1; align-items: center; gap: .4rem; width: fit-content; min-height: 2rem; color: var(--blue-600); font-size: .78rem; font-weight: 800; }
.playlist-console__live i { width: .45rem; height: .45rem; border-radius: 50%; background: #26a269; box-shadow: 0 0 0 .22rem color-mix(in srgb, #26a269 16%, transparent); }
.playlist-form { margin-block: 1rem; padding-block: 1rem; border-block: 1px solid var(--line); }
.playlist-form__control { display: grid; grid-template-columns: minmax(0, 1fr); gap: .6rem; }
.playlist-form__control .btn { min-height: 2.75rem; white-space: nowrap; }
.module-error { margin: .75rem 0 0; padding: .75rem; border: 1px solid color-mix(in srgb, var(--coral) 45%, transparent); border-radius: var(--radius-sm); color: #c6324a; font-size: .875rem; }
.playlist-preview__heading { display: flex; align-items: center; justify-content: space-between; gap: .75rem; margin-bottom: .35rem; }
.playlist-preview__heading > span { display: inline-flex; align-items: center; gap: .4rem; color: var(--ink-2); font-size: .85rem; font-weight: 800; }
.playlist-preview__heading :deep(svg) { width: 1rem; height: 1rem; }
.icon-button { display: inline-grid; place-items: center; flex: none; width: 2.75rem; height: 2.75rem; border: 1px solid var(--line); border-radius: .45rem; color: var(--ink-3); }
.icon-button:hover { border-color: var(--blue-300); color: var(--blue-600); }
.icon-button :deep(svg) { width: 1rem; height: 1rem; }
.playlist-preview { max-height: 22rem; margin: 0; padding: 0; overflow-y: auto; overscroll-behavior: contain; list-style: none; }
.playlist-preview li { display: grid; grid-template-columns: 1.75rem 2.5rem minmax(0, 1fr) auto; align-items: center; gap: .6rem; min-height: 3.75rem; padding: .5rem .25rem; border-bottom: 1px solid var(--line-soft); }
.playlist-preview li:last-child { border-bottom: 0; }
.playlist-preview__index { color: var(--ink-3); font-family: var(--font-mono); font-size: .72rem; text-align: center; }
.playlist-preview li > img, .playlist-preview__fallback { width: 2.5rem; height: 2.5rem; border-radius: .35rem; object-fit: cover; }
.playlist-preview__fallback { display: grid; place-items: center; background: var(--blue-100); color: var(--blue-500); }
.playlist-preview__fallback :deep(svg) { width: 1rem; height: 1rem; }
.playlist-preview__track { display: grid; min-width: 0; }
.playlist-preview__track strong, .playlist-preview__track small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.playlist-preview__track strong { font-size: .88rem; }
.playlist-preview__track small { margin-top: .1rem; color: var(--ink-3); font-size: .75rem; }
.playlist-preview time { color: var(--ink-3); font-family: var(--font-mono); font-size: .72rem; }
.local-library { min-width: 0; border-block: 1px solid var(--line); }
.local-library summary { display: grid; grid-template-columns: 2.75rem minmax(0, 1fr) 2.75rem; align-items: center; gap: .7rem; min-height: 4.75rem; padding: .65rem .25rem; cursor: pointer; list-style: none; }
.local-library summary::-webkit-details-marker { display: none; }
.local-library__icon { display: grid; place-items: center; width: 2.75rem; height: 2.75rem; border-radius: .45rem; background: var(--blue-100); color: var(--blue-600); }
.local-library__icon :deep(svg), .local-library__chevron { width: 1.1rem; height: 1.1rem; }
.local-library summary > span:nth-child(2) { display: grid; min-width: 0; }
.local-library summary strong { font-size: .95rem; }
.local-library summary small { color: var(--ink-3); font-size: .78rem; }
.local-library__chevron { justify-self: center; color: var(--ink-3); transition: transform .2s; }
.local-library[open] .local-library__chevron { transform: rotate(180deg); }
.local-library__content { padding: 1rem 0 0; border-top: 1px solid var(--line); }
.track-form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; margin-bottom: 2rem; padding: 0 .25rem 1.5rem; border-bottom: 1px solid var(--line); }
.track-form > header, .track-list > header { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: .75rem; }
.track-form > header { grid-column: 1 / -1; padding-bottom: .8rem; border-bottom: 1px solid var(--line); }
.track-form .eyebrow, .track-list .eyebrow { margin: 0 0 .2rem; }
.track-form h2, .track-list h2 { font-size: 1.25rem; }
.track-form__actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: .6rem; }
.track-form .module-error { margin: 0; }
.track-list > header { margin-bottom: 1rem; }
.track-grid { display: grid; grid-template-columns: minmax(0, 1fr); }
.track-card { display: grid; grid-template-columns: 4rem minmax(0, 1fr); gap: .8rem; min-width: 0; padding: .85rem .25rem; border-bottom: 1px solid var(--line); }
.track-card > img, .track-card__fallback { width: 4rem; aspect-ratio: 1; border-radius: .45rem; object-fit: cover; }
.track-card__fallback { display: grid; place-items: center; background: var(--blue-100); color: var(--blue-500); }
.track-card__fallback :deep(svg) { width: 1.2rem; height: 1.2rem; }
.track-card__copy { min-width: 0; }
.track-card__index { color: var(--gold-600); font-family: var(--font-mono); font-size: .875rem; }
.track-card h3 { overflow-wrap: anywhere; font-size: 1.05rem; }
.track-card p { margin: .1rem 0; color: var(--ink-3); font-size: .875rem; overflow-wrap: anywhere; }
.track-card__meta { display: flex; flex-wrap: wrap; gap: .4rem .8rem; color: var(--ink-3); font-size: .875rem; }
.track-card audio { grid-column: 1 / -1; width: 100%; min-height: 2.75rem; }
.track-card footer { display: flex; grid-column: 1 / -1; flex-wrap: wrap; justify-content: flex-end; gap: .45rem; }
.music-admin .btn :deep(svg), .track-list :deep(svg) { flex: none; width: 1rem; height: 1rem; }
.is-spinning { animation: music-spin 1s linear infinite; }

@keyframes music-spin { to { transform: rotate(360deg); } }

@media (min-width: 48rem) {
  .playlist-console { padding: 1.25rem; }
  .playlist-console__identity { grid-template-columns: 5.5rem minmax(0, 1fr) auto; }
  .playlist-console__cover { width: 5.5rem; }
  .playlist-console__live { grid-column: auto; align-self: start; }
  .playlist-form__control { grid-template-columns: minmax(0, 1fr) auto; }
  .playlist-preview li { grid-template-columns: 2.25rem 2.75rem minmax(0, 1fr) 4rem; padding-inline: .5rem; }
  .playlist-preview li > img, .playlist-preview__fallback { width: 2.75rem; height: 2.75rem; }
  .local-library summary { padding-inline: .5rem; }
  .local-library__content { padding: 1.25rem .5rem 0; }
  .track-form { grid-template-columns: repeat(2, minmax(0, 1fr)); padding: 0 0 1.5rem; }
  .track-form__wide { grid-column: 1 / -1; }
  .track-card { grid-template-columns: 4rem minmax(0, 1fr) minmax(14rem, .65fr) auto; align-items: center; }
  .track-card audio { grid-column: auto; }
  .track-card footer { grid-column: auto; flex-wrap: nowrap; padding: 0; }
}
</style>
