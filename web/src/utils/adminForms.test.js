import { describe, expect, it } from 'vitest'
import {
  buildCollectionPayload,
  buildLinkPayload,
  buildSettingsPayload,
  buildTrackPayload,
  classifyMediaMime,
  classifySettingKey,
  mediaDisplayData,
  normalizeCollectionRating,
  parseMomentImages,
  parseTrackDuration,
  validateHttpUrl,
} from './adminForms'

describe('collection admin form helpers', () => {
  it.each([
    ['8', 8],
    [7, 7],
    ['12', 10],
    [-3, 0],
    ['not-a-rating', 0],
  ])('normalizes rating %j to an integer in the backend 0..10 range', (value, expected) => {
    expect(normalizeCollectionRating(value)).toBe(expected)
  })

  it('builds the complete backend payload and falls back to backend kind/status defaults', () => {
    expect(buildCollectionPayload({
      kind: 'movie',
      title: '  蓝色时期  ',
      subtitle: '  Blue Period ',
      cover: ' https://img.example/blue.jpg ',
      status: 'paused',
      rating: '15',
      progress: ' 12 / 12 ',
      comment: '  好看  ',
      link: ' https://bgm.tv/subject/1 ',
      bangumiId: '123',
      pinned: 1,
      sort: '9',
    })).toEqual({
      kind: 'anime',
      title: '蓝色时期',
      subtitle: 'Blue Period',
      cover: 'https://img.example/blue.jpg',
      status: 'watching',
      rating: 10,
      progress: '12 / 12',
      comment: '好看',
      link: 'https://bgm.tv/subject/1',
      bangumiId: 123,
      pinned: true,
      sort: 9,
    })

    expect(buildCollectionPayload({ kind: 'book', status: 'done' })).toMatchObject({
      kind: 'book',
      status: 'done',
    })
  })
})

describe('moment admin form helpers', () => {
  it('splits newline and both comma variants, trims, removes blanks and duplicates, then caps at nine', () => {
    const value = [
      ' /uploads/one.jpg, https://img.example/two.png，/uploads/three.webp ',
      '/uploads/one.jpg',
      '',
      '/4.jpg,/5.jpg,/6.jpg,/7.jpg,/8.jpg,/9.jpg,/10.jpg',
    ].join('\n')

    expect(parseMomentImages(value)).toEqual([
      '/uploads/one.jpg',
      'https://img.example/two.png',
      '/uploads/three.webp',
      '/4.jpg',
      '/5.jpg',
      '/6.jpg',
      '/7.jpg',
      '/8.jpg',
      '/9.jpg',
    ])
  })
})

describe('track admin form helpers', () => {
  it.each([
    [95, 95],
    ['95', 95],
    ['02:05', 125],
    ['1:02:03', 3723],
    ['1:60', 0],
    ['broken', 0],
    [-8, 0],
    ['', 0],
  ])('parses duration %j to backend seconds', (value, expected) => {
    expect(parseTrackDuration(value)).toBe(expected)
  })

  it('builds the complete track payload with parsed duration and numeric sort', () => {
    expect(buildTrackPayload({
      title: '  Rainy Studio ',
      artist: '  Aki ',
      album: '  Blue Hour ',
      cover: ' /uploads/cover.webp ',
      src: ' /uploads/rain.flac ',
      duration: '03:21',
      sort: '4',
    })).toEqual({
      title: 'Rainy Studio',
      artist: 'Aki',
      album: 'Blue Hour',
      cover: '/uploads/cover.webp',
      src: '/uploads/rain.flac',
      duration: 201,
      sort: 4,
    })
  })
})

describe('link admin form helpers', () => {
  it('accepts trimmed http(s) URLs and returns a clear validation result for invalid schemes', () => {
    expect(validateHttpUrl('  https://friend.example/path  ')).toEqual({
      valid: true,
      value: 'https://friend.example/path',
      error: '',
    })

    expect(validateHttpUrl('javascript:alert(1)')).toEqual({
      valid: false,
      value: '',
      error: '友链地址必须是有效的 http:// 或 https:// 链接',
    })
  })

  it('builds a complete validated link payload and never exposes an invalid payload', () => {
    expect(buildLinkPayload({
      name: '  海边编辑部 ',
      url: ' https://friend.example ',
      avatar: ' /uploads/friend.png ',
      note: '  交换夏日来信  ',
      sort: '7',
    })).toEqual({
      valid: true,
      error: '',
      payload: {
        name: '海边编辑部',
        url: 'https://friend.example/',
        avatar: '/uploads/friend.png',
        note: '交换夏日来信',
        sort: 7,
      },
    })

    expect(buildLinkPayload({ name: '危险友链', url: 'data:text/html,bad' })).toEqual({
      valid: false,
      error: '友链地址必须是有效的 http:// 或 https:// 链接',
      payload: null,
    })
  })
})

describe('settings admin form helpers', () => {
  it('distinguishes backend text and image whitelist keys and rejects unknown keys', () => {
    expect(classifySettingKey('site_title')).toBe('text')
    expect(classifySettingKey('home_notice_title')).toBe('text')
    expect(classifySettingKey('home_notice_content')).toBe('text')
    expect(classifySettingKey('site_banner')).toBe('image')
    expect(classifySettingKey('admin_token')).toBeNull()
  })

  it('sends only backend-whitelisted keys while preserving empty strings used to clear values', () => {
    expect(buildSettingsPayload({
      site_title: '不辍·夏刊',
      site_subtitle: '',
      site_description: '记录蓝色时刻',
      author_name: '不辍',
      author_bio: '',
      footer_note: 'Vue + Go',
      mascot_hint: '',
      icp: '',
      home_notice_title: '维护通知',
      home_notice_content: '今晚 22:00 至 23:00 更新站点。',
      site_banner: '',
      author_avatar: '/uploads/avatar.png',
      mascot_image: '',
      default_cover: '/uploads/default.webp',
      admin_token: 'must-not-leak',
      unknown: 'must-not-send',
    })).toEqual({
      site_title: '不辍·夏刊',
      site_subtitle: '',
      site_description: '记录蓝色时刻',
      author_name: '不辍',
      author_bio: '',
      footer_note: 'Vue + Go',
      mascot_hint: '',
      icp: '',
      home_notice_title: '维护通知',
      home_notice_content: '今晚 22:00 至 23:00 更新站点。',
      site_banner: '',
      author_avatar: '/uploads/avatar.png',
      mascot_image: '',
      default_cover: '/uploads/default.webp',
    })
  })
})

describe('media admin display helpers', () => {
  it.each([
    ['image/webp', 'image'],
    ['audio/mpeg', 'audio'],
    ['application/pdf', 'other'],
    ['', 'other'],
  ])('classifies %j as %s', (mime, expected) => {
    expect(classifyMediaMime(mime)).toBe(expected)
  })

  it('provides safe normalized display data for image, audio and other rows', () => {
    expect(mediaDisplayData({
      id: 8,
      filename: 'stored.webp',
      original: '夏日 海报.webp',
      mime: 'IMAGE/WEBP; charset=binary',
      bytes: 1536,
      url: '/uploads/stored.webp',
      createdAt: '2026-07-28T09:00:00+08:00',
    })).toEqual({
      id: 8,
      filename: 'stored.webp',
      original: '夏日 海报.webp',
      mime: 'image/webp',
      kind: 'image',
      kindLabel: '图片',
      sizeLabel: '1.5 KB',
      url: '/uploads/stored.webp',
      createdAt: '2026-07-28T09:00:00+08:00',
    })
  })
})
