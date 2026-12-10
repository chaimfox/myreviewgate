import { describe, it, expect, vi, afterEach } from 'vitest'

vi.mock('@/lib/email', () => ({ sendBadGoogleReviewEmail: vi.fn() }))
vi.mock('@/lib/draft', () => ({ draftPendingReviews: vi.fn() }))
vi.mock('@/lib/whatsapp', () => ({ whatsappReady: vi.fn(), alertPeople: vi.fn(), sendReviewAlert: vi.fn() }))

const { googleLocationPatch, readLocation } = await import('../lib/google.js')
const tokenRow = { access_token: 'at', expires_at: new Date(Date.now() + 3_600_000).toISOString() }

afterEach(() => vi.unstubAllGlobals())

describe('Google profile edits', () => {
  it('sends the description and categories with their update masks', () => {
    const { body, mask } = googleLocationPatch({
      description: '  בית קפה שכונתי  ',
      categories: { primary: 'categories/gcid:cafe', additional: ['categories/gcid:bakery', 'categories/gcid:cafe'] },
    })
    expect(mask).toBe('profile.description,categories')
    expect(body.profile).toEqual({ description: 'בית קפה שכונתי' })
    expect(body.categories).toEqual({ primaryCategory: { name: 'categories/gcid:cafe' }, additionalCategories: [{ name: 'categories/gcid:bakery' }] })
  })

  it('refuses what Google would reject', () => {
    expect(() => googleLocationPatch({ description: 'x'.repeat(751) })).toThrow('750')
    expect(() => googleLocationPatch({ description: 'בקרו ב-www.cafe.co.il' })).toThrow('קישורים')
    expect(() => googleLocationPatch({ categories: { primary: '', additional: [] } })).toThrow('ראשית')
    expect(() => googleLocationPatch({ categories: { primary: 'categories/gcid:a', additional: Array.from({ length: 10 }, (_, i) => `categories/gcid:b${i}`) } })).toThrow('9')
  })

  it('keeps split shifts and overnight hours on the same day', () => {
    const { body } = googleLocationPatch({ hours: [
      { day: 'SUNDAY', open: '08:00', close: '12:00' }, { day: 'SUNDAY', open: '17:00', close: '02:00' },
    ] })
    expect(body.regularHours.periods).toEqual([
      { openDay: 'SUNDAY', openTime: { hours: 8, minutes: 0 }, closeDay: 'SUNDAY', closeTime: { hours: 12, minutes: 0 } },
      { openDay: 'SUNDAY', openTime: { hours: 17, minutes: 0 }, closeDay: 'MONDAY', closeTime: { hours: 2, minutes: 0 } },
    ])
  })

  it('reads the profile in the shape the form edits, without past special hours', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ json: async () => ({
      title: 'קפה הרצל', phoneNumbers: { primaryPhone: '03-1234567' }, websiteUri: 'https://cafe.co.il',
      profile: { description: 'תיאור' },
      regularHours: { periods: [{ openDay: 'MONDAY', openTime: { hours: 9 }, closeDay: 'MONDAY', closeTime: { hours: 17, minutes: 30 } }] },
      specialHours: { specialHourPeriods: [
        { startDate: { year: 2020, month: 1, day: 1 }, closed: true },
        { startDate: { year: 2099, month: 4, day: 5 }, openTime: { hours: 10 }, closeTime: { hours: 14 } },
      ] },
      categories: { primaryCategory: { name: 'categories/gcid:cafe', displayName: 'בית קפה' } },
      metadata: { hasPendingEdits: true, mapsUri: 'https://maps.google.com/?cid=1' },
    }) })))
    const p = await readLocation(tokenRow, 'accounts/1/locations/9')
    expect(p).toMatchObject({
      title: 'קפה הרצל', phone: '03-1234567', description: 'תיאור', pendingEdits: true,
      hours: [{ day: 'MONDAY', open: '09:00', close: '17:30' }],
      specialHours: [{ date: '2099-04-05', open: '10:00', close: '14:00' }],
      categories: { primary: { name: 'categories/gcid:cafe', displayName: 'בית קפה' }, additional: [] },
    })
  })
})
