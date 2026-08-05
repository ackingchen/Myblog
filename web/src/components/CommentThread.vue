<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { api } from '@/api'
import { useRequest } from '@/composables/useRequest'
import { useNoticesStore } from '@/stores/notices'
import { formatDateTime } from '@/utils/format'
import {
  COMMENT_LIMITS,
  buildCommentPayload,
  safeWebsiteHref,
  validateCommentPayload,
} from '@/utils/comments'
import PageState from './PageState.vue'

const props = defineProps({
  slug: { type: String, required: true },
})

const notices = useNoticesStore()
const commentsState = useRequest((slug) => api.comments(slug), [])
const replyTo = ref(null)
const fieldErrors = ref({})
const submissionFeedback = ref('')
const submissionFailed = ref(false)
const pendingSlugs = ref(new Set())
const form = reactive({ author: '', website: '', content: '' })

const comments = computed(() => Array.isArray(commentsState.data.value) ? commentsState.data.value : [])
const commentCount = computed(() => comments.value.reduce(
  (total, comment) => total + 1 + (Array.isArray(comment.replies) ? comment.replies.length : 0),
  0,
))
const submitting = computed(() => pendingSlugs.value.has(props.slug))

function setPending(slug, pending) {
  const next = new Set(pendingSlugs.value)
  pending ? next.add(slug) : next.delete(slug)
  pendingSlugs.value = next
}

function clearSubmissionState() {
  fieldErrors.value = {}
  submissionFeedback.value = ''
  submissionFailed.value = false
}

function loadComments(slug = props.slug) {
  return commentsState.run(slug).catch(() => undefined)
}

function startReply(comment) {
  replyTo.value = { id: comment.id, author: comment.author || '这位读者' }
  clearSubmissionState()
}

function cancelReply() {
  replyTo.value = null
  clearSubmissionState()
}

function appendCreatedComment(created, payload) {
  const nextComment = {
    ...created,
    author: created?.author || payload.author,
    website: created?.website ?? payload.website,
    content: created?.content || payload.content,
    parentId: created?.parentId ?? payload.parentId,
    replies: Array.isArray(created?.replies) ? created.replies : [],
  }
  const current = comments.value

  if (!payload.parentId) {
    commentsState.data.value = [...current, nextComment]
    return
  }

  let inserted = false
  commentsState.data.value = current.map((comment) => {
    const replies = Array.isArray(comment.replies) ? comment.replies : []
    const belongsHere = comment.id === payload.parentId
      || replies.some((reply) => reply.id === payload.parentId)
    if (!belongsHere) return comment
    inserted = true
    return { ...comment, replies: [...replies, nextComment] }
  })

  if (!inserted) loadComments()
}

async function submitComment() {
  const slug = props.slug
  if (pendingSlugs.value.has(slug)) return

  const payload = buildCommentPayload({
    ...form,
    parentId: replyTo.value?.id,
  })
  const errors = validateCommentPayload(payload)
  fieldErrors.value = errors
  if (Object.keys(errors).length) {
    submissionFailed.value = true
    submissionFeedback.value = '请检查标记的字段后再发表。'
    return
  }

  setPending(slug, true)
  clearSubmissionState()
  try {
    const created = await api.addComment(slug, payload)
    if (props.slug !== slug) return
    commentsState.reset(commentsState.data.value)
    appendCreatedComment(created || {}, payload)
    form.content = ''
    replyTo.value = null
    submissionFeedback.value = '留言已发表，谢谢你的回声。'
    notices.success(submissionFeedback.value)
  } catch (error) {
    if (props.slug !== slug) return
    submissionFailed.value = true
    submissionFeedback.value = error?.message || '留言没能发表，请稍后再试。'
    notices.error(submissionFeedback.value)
  } finally {
    setPending(slug, false)
  }
}

watch(
  () => props.slug,
  (slug) => {
    commentsState.reset([])
    replyTo.value = null
    form.content = ''
    clearSubmissionState()
    loadComments(slug)
  },
  { immediate: true },
)
</script>

<template>
  <section class="comment-thread glass glass-lit" aria-labelledby="comment-thread-title">
    <header class="comment-thread__header">
      <div>
        <p class="eyebrow">READER NOTES</p>
        <h2 id="comment-thread-title">{{ commentCount }} 条留言</h2>
      </div>
      <p>你的回声，会让这篇文章继续生长。</p>
    </header>

    <PageState
      :loading="commentsState.loading.value"
      :error="commentsState.error.value"
      :empty="comments.length === 0"
      loading-text="正在加载留言…"
      empty-title="还没有留言"
      empty-text="来做第一个留下脚印的人吧。"
      @retry="loadComments()"
    >
      <ol class="comment-thread__list">
        <li v-for="comment in comments" :key="comment.id" class="comment-thread__group">
          <article class="comment-thread__item" :data-comment-id="comment.id">
            <span class="comment-thread__avatar" aria-hidden="true">{{ (comment.author || '?').slice(0, 1).toUpperCase() }}</span>
            <div class="comment-thread__content">
              <header class="comment-thread__meta">
                <a
                  v-if="safeWebsiteHref(comment.website)"
                  class="comment-thread__author"
                  :href="safeWebsiteHref(comment.website)"
                  target="_blank"
                  rel="noopener nofollow noreferrer"
                >{{ comment.author }}</a>
                <span v-else class="comment-thread__author">{{ comment.author }}</span>
                <time :datetime="comment.createdAt">{{ formatDateTime(comment.createdAt) }}</time>
              </header>
              <p class="comment-thread__body">{{ comment.content }}</p>
              <button type="button" class="comment-thread__reply" :data-reply-to="comment.id" @click="startReply(comment)">
                回复
              </button>
            </div>
          </article>

          <ol v-if="comment.replies?.length" class="comment-thread__replies">
            <li v-for="reply in comment.replies" :key="reply.id">
              <article
                class="comment-thread__item comment-thread__item--reply"
                :data-comment-id="reply.id"
              >
                <span class="comment-thread__avatar" aria-hidden="true">{{ (reply.author || '?').slice(0, 1).toUpperCase() }}</span>
                <div class="comment-thread__content">
                  <header class="comment-thread__meta">
                    <a
                      v-if="safeWebsiteHref(reply.website)"
                      class="comment-thread__author"
                      :href="safeWebsiteHref(reply.website)"
                      target="_blank"
                      rel="noopener nofollow noreferrer"
                    >{{ reply.author }}</a>
                    <span v-else class="comment-thread__author">{{ reply.author }}</span>
                    <time :datetime="reply.createdAt">{{ formatDateTime(reply.createdAt) }}</time>
                  </header>
                  <p class="comment-thread__body">{{ reply.content }}</p>
                  <button type="button" class="comment-thread__reply" :data-reply-to="reply.id" @click="startReply(reply)">
                    回复
                  </button>
                </div>
              </article>
            </li>
          </ol>
        </li>
      </ol>
    </PageState>

    <form class="comment-form" novalidate @submit.prevent="submitComment">
      <div class="comment-form__heading">
        <div>
          <p class="eyebrow">JOIN THE THREAD</p>
          <h3>{{ replyTo ? `回复 ${replyTo.author}` : '写下你的想法' }}</h3>
        </div>
        <button v-if="replyTo" type="button" class="btn btn-ghost btn-sm" data-action="cancel-reply" @click="cancelReply">
          取消回复
        </button>
      </div>

      <div class="comment-form__row">
        <div class="field">
          <label for="comment-author">称呼</label>
          <input
            id="comment-author"
            v-model="form.author"
            name="author"
            autocomplete="name"
            required
            :maxlength="COMMENT_LIMITS.author"
            :aria-invalid="fieldErrors.author ? 'true' : 'false'"
            aria-describedby="comment-author-error"
          >
          <p id="comment-author-error" class="field-note comment-form__error" data-field-error="author">{{ fieldErrors.author || '' }}</p>
        </div>
        <div class="field">
          <label for="comment-website">网站（可选）</label>
          <input
            id="comment-website"
            v-model="form.website"
            name="website"
            type="url"
            inputmode="url"
            autocomplete="url"
            placeholder="https://example.com"
            :maxlength="COMMENT_LIMITS.website"
            :aria-invalid="fieldErrors.website ? 'true' : 'false'"
            aria-describedby="comment-website-error"
          >
          <p id="comment-website-error" class="field-note comment-form__error" data-field-error="website">{{ fieldErrors.website || '' }}</p>
        </div>
      </div>

      <div class="field">
        <label for="comment-content">留言内容</label>
        <textarea
          id="comment-content"
          v-model="form.content"
          name="content"
          required
          :maxlength="COMMENT_LIMITS.content"
          :aria-invalid="fieldErrors.content ? 'true' : 'false'"
          aria-describedby="comment-content-note comment-content-error"
        ></textarea>
        <div class="comment-form__notes">
          <p id="comment-content-note" class="field-note">会按原样保留换行，不解析 HTML。</p>
          <span>{{ form.content.length }} / {{ COMMENT_LIMITS.content }}</span>
        </div>
        <p id="comment-content-error" class="field-note comment-form__error" data-field-error="content">{{ fieldErrors.content || '' }}</p>
      </div>

      <div class="comment-form__actions">
        <button type="submit" class="btn" :disabled="submitting">
          {{ submitting ? '正在发表…' : replyTo ? '发表回复' : '发表留言' }}
        </button>
        <p
          v-if="submissionFeedback"
          class="comment-form__feedback"
          :role="submissionFailed ? 'alert' : 'status'"
          aria-live="polite"
        >{{ submissionFeedback }}</p>
      </div>
    </form>
  </section>
</template>

<style scoped>
.comment-thread { display: grid; gap: 1.25rem; min-width: 0; padding: 1rem; }
.comment-thread__header { display: grid; gap: .5rem; padding-bottom: 1rem; border-bottom: 1px solid var(--line); }
.comment-thread__header .eyebrow, .comment-form__heading .eyebrow { margin: 0 0 .2rem; font-size: .72rem; }
.comment-thread__header h2 { font-size: 1.3rem; }
.comment-thread__header > p { margin: 0; color: var(--ink-3); font-size: .875rem; }
.comment-thread__list, .comment-thread__replies { display: grid; gap: .85rem; margin: 0; padding: 0; list-style: none; }
.comment-thread__group { display: grid; gap: .75rem; min-width: 0; }
.comment-thread__item { display: grid; grid-template-columns: 2.75rem minmax(0, 1fr); gap: .75rem; min-width: 0; }
.comment-thread__item--reply { padding: .8rem; border: 1px solid var(--line-soft); border-radius: var(--radius-sm); background: var(--glass-bg-2); }
.comment-thread__replies { margin-left: 1rem; padding-left: .75rem; border-left: .15rem solid var(--blue-100); }
.comment-thread__avatar {
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--blue-200), var(--gold-200));
  color: var(--ink);
  font-weight: 800;
}
.comment-thread__content { min-width: 0; }
.comment-thread__meta { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
.comment-thread__author { color: var(--ink); font-weight: 750; overflow-wrap: anywhere; }
a.comment-thread__author { color: var(--blue-600); text-decoration: underline; text-underline-offset: .2em; }
.comment-thread__meta time { color: var(--ink-3); font-size: .8rem; }
.comment-thread__body { margin: .45rem 0; color: var(--ink-2); white-space: pre-wrap; overflow-wrap: anywhere; }
.comment-thread__reply {
  min-height: 2.75rem;
  padding: .35rem .65rem;
  color: var(--blue-600);
  font-size: .875rem;
  font-weight: 700;
}
.comment-form { display: grid; gap: 1rem; padding-top: 1.15rem; border-top: 1px solid var(--line); }
.comment-form__heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .75rem; }
.comment-form__heading h3 { font-size: 1.05rem; }
.comment-form__row { display: grid; gap: .85rem; }
.comment-form__error { min-height: 1.35rem; color: var(--coral); }
.comment-form__notes, .comment-form__actions { display: flex; flex-wrap: wrap; align-items: center; gap: .75rem; }
.comment-form__notes { justify-content: space-between; color: var(--ink-3); font-size: .8rem; }
.comment-form__notes span { font-variant-numeric: tabular-nums; }
.comment-form__feedback { flex: 1 1 14rem; margin: 0; color: var(--ink-3); font-size: .875rem; }
.comment-form__feedback[role="alert"] { color: var(--coral); }

@media (min-width: 48rem) {
  .comment-thread { padding: 1.5rem; }
  .comment-thread__header { grid-template-columns: minmax(0, 1fr) auto; align-items: end; }
  .comment-form__row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .comment-thread__replies { margin-left: 3.5rem; }
}
</style>
