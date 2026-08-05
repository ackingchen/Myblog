import { describe, expect, it } from 'vitest'
import {
  buildCommentPayload,
  safeWebsiteHref,
  validateCommentPayload,
} from './comments'

describe('comment utilities', () => {
  it('trims top-level fields and defaults an omitted website', () => {
    expect(buildCommentPayload({ author: ' A ', content: ' hi ' })).toEqual({
      author: 'A',
      website: '',
      content: 'hi',
    })
  })

  it('keeps a valid reply parent in the trimmed payload', () => {
    expect(buildCommentPayload({ author: ' A ', content: ' hi ', parentId: 3 })).toEqual({
      author: 'A',
      website: '',
      content: 'hi',
      parentId: 3,
    })
  })

  it('rejects missing and over-limit author or content values', () => {
    expect(validateCommentPayload(buildCommentPayload({ author: ' ', content: 'hello' }))).toMatchObject({
      author: expect.any(String),
    })
    expect(validateCommentPayload(buildCommentPayload({ author: 'A'.repeat(41), content: 'hello' }))).toMatchObject({
      author: expect.any(String),
    })
    expect(validateCommentPayload(buildCommentPayload({ author: 'A', content: ' ' }))).toMatchObject({
      content: expect.any(String),
    })
    expect(validateCommentPayload(buildCommentPayload({ author: 'A', content: 'x'.repeat(2001) }))).toMatchObject({
      content: expect.any(String),
    })
  })

  it('accepts only complete http or https website links within the limit', () => {
    const safe = buildCommentPayload({
      author: 'A',
      content: 'hello',
      website: ' https://example.com/profile ',
    })
    expect(validateCommentPayload(safe)).toEqual({})
    expect(safeWebsiteHref(safe.website)).toBe('https://example.com/profile')

    for (const website of [
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      '//example.com',
      'example.com',
      'https://',
      `https://example.com/${'x'.repeat(490)}`,
    ]) {
      const payload = buildCommentPayload({ author: 'A', content: 'hello', website })
      expect(validateCommentPayload(payload).website).toEqual(expect.any(String))
      expect(safeWebsiteHref(payload.website)).toBe('')
    }
  })
})
