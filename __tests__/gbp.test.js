import { describe, it, expect, vi, afterEach } from 'vitest'

vi.mock('@/lib/google', () => ({ getValidToken: async () => 'at' }))
const { postBody, deleteNamed, performance, addPhoto } = await import('../lib/gbp.js')
const tok = {}
afterEach(() => vi.unstubAllGlobals())

describe('Google posts', () => {
  it('builds an update with a photo and a button', () => {
    expect(postBody({ type: 'STANDARD', text: ' מנה חדשה ', photoUrl: 'https://x.supabase.co/a.jpg', cta: 'ORDER', ctaUrl: 'https://cafe.co.il' })).toEqual({
      languageCode: 'he', topicType: 'STANDARD', summary: 'מנה חדשה',
      media: [{ mediaFormat: 'PHOTO', sourceUrl: 'https://x.supabase.co/a.jpg' }],
      callToAction: { actionType: 'ORDER', url: 'https://cafe.co.il' },
    })
  })

  it('builds an offer with dates and coupon, and a call button needs no link', () => {
    const b = postBody({ type: 'OFFER', text: '', title: '1+1', start: '2027-01-01', end: '2027-01-31', coupon: 'WIN' })
    expect(b.event).toEqual({ title: '1+1', schedule: { startDate: { year: 2027, month: 1, day: 1 }, endDate: { year: 2027, month: 1, day: 31 } } })
    expect(b.offer).toEqual({ couponCode: 'WIN' })
    expect(postBody({ text: 'x', cta: 'CALL' }).callToAction).toEqual({ actionType: 'CALL' })
  })

  it('refuses posts Google would reject', () => {
    expect(() => postBody({ text: '' })).toThrow('תוכן')
    expect(() => postBody({ text: 'x', cta: 'BOOK' })).toThrow('קישור')
    expect(() => postBody({ type: 'EVENT', text: 'x', title: 'ערב', start: '2027-02-02', end: '2027-02-01' })).toThrow('לפני')
    expect(() => postBody({ type: 'EVENT', text: 'x', title: '', start: '2027-02-02', end: '2027-02-03' })).toThrow('כותרת')
  })
})

describe('deleting from Google', () => {
  it('only deletes items of the same location', async () => {
    const f = vi.fn(async () => ({ status: 204 }))
    vi.stubGlobal('fetch', f)
    await expect(deleteNamed(tok, 'accounts/1/locations/9', 'accounts/1/locations/8/localPosts/p', 'localPosts')).rejects.toThrow()
    await deleteNamed(tok, 'accounts/1/locations/9', 'accounts/1/locations/9/media/m', 'media')
    expect(f.mock.calls[0][0]).toBe('https://mybusiness.googleapis.com/v4/accounts/1/locations/9/media/m')
    expect(f.mock.calls[0][1].method).toBe('DELETE')
  })

  it('checks the photo category and URL', () => {
    expect(() => addPhoto(tok, 'accounts/1/locations/9', { url: 'https://a/b.jpg', category: 'SELFIE' })).toThrow()
    expect(() => addPhoto(tok, 'accounts/1/locations/9', { url: 'http://a/b.jpg', category: 'LOGO' })).toThrow()
  })
})

describe('performance', () => {
  it('adds mobile and desktop views per day and totals the range', async () => {
    const f = vi.fn(async () => ({ status: 200, json: async () => ({ multiDailyMetricTimeSeries: [{ dailyMetricTimeSeries: [
      { dailyMetric: 'BUSINESS_IMPRESSIONS_MOBILE_SEARCH', timeSeries: { datedValues: [{ date: { year: 2026, month: 12, day: 1 }, value: '10' }, { date: { year: 2026, month: 12, day: 2 } }] } },
      { dailyMetric: 'BUSINESS_IMPRESSIONS_DESKTOP_SEARCH', timeSeries: { datedValues: [{ date: { year: 2026, month: 12, day: 1 }, value: '5' }] } },
      { dailyMetric: 'CALL_CLICKS', timeSeries: { datedValues: [{ date: { year: 2026, month: 12, day: 2 }, value: '3' }] } },
    ] }] }) }))
    vi.stubGlobal('fetch', f)
    const r = await performance(tok, 'accounts/1/locations/9', 30)
    expect(f.mock.calls[0][0]).toMatch(/^https:\/\/businessprofileperformance\.googleapis\.com\/v1\/locations\/9:fetchMultiDailyMetricsTimeSeries\?/)
    expect(r.days).toEqual([
      { date: '2026-12-01', search: 15, maps: 0, calls: 0, website: 0, directions: 0 },
      { date: '2026-12-02', search: 0, maps: 0, calls: 3, website: 0, directions: 0 },
    ])
    expect(r.totals).toEqual({ search: 15, maps: 0, calls: 3, website: 0, directions: 0 })
  })
})
