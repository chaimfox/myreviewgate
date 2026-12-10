import { getValidToken } from '@/lib/google'

// Posts, photos and performance on Google Business Profile, for one location ('accounts/a/locations/l').

async function call(tokenRow, url, init = {}) {
  const token = await getValidToken(tokenRow)
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
    cache: 'no-store',
  })
  const data = res.status === 204 ? {} : await res.json().catch(() => ({}))
  if (data.error) {
    const err = new Error(`Google: ${data.error.message}`)
    if (data.error.code === 401) err.reconnect = true
    if (data.error.code === 403 && /has not been used|is disabled/i.test(data.error.message)) err.apiDisabled = true
    throw err
  }
  return data
}

const V4 = 'https://mybusiness.googleapis.com/v4'

/* ── Posts ─────────────────────────────────────────────── */

export const POST_TYPES = ['STANDARD', 'OFFER', 'EVENT']
export const CTA_TYPES = ['BOOK', 'ORDER', 'SHOP', 'LEARN_MORE', 'SIGN_UP', 'CALL']

const ymd = s => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? '')
  if (!m) throw new Error('תאריך לא תקין')
  return { year: +m[1], month: +m[2], day: +m[3] }
}

// The localPost body for Google from the post form; throws on what Google would refuse.
export function postBody({ type = 'STANDARD', text, photoUrl, cta, ctaUrl, title, start, end, coupon, terms }) {
  if (!POST_TYPES.includes(type)) throw new Error('סוג פוסט לא תקין')
  const summary = String(text ?? '').trim()
  if (!summary && type === 'STANDARD') throw new Error('כתבו את תוכן הפוסט')
  if (summary.length > 1500) throw new Error('הפוסט ארוך מ-1500 תווים')
  const body = { languageCode: 'he', topicType: type, summary }
  if (photoUrl) {
    if (!/^https:\/\/\S+$/.test(photoUrl)) throw new Error('תמונה לא תקינה')
    body.media = [{ mediaFormat: 'PHOTO', sourceUrl: photoUrl }]
  }
  if (cta && type !== 'OFFER') {
    if (!CTA_TYPES.includes(cta)) throw new Error('כפתור לא תקין')
    if (cta !== 'CALL' && !/^https?:\/\/\S+$/.test(ctaUrl ?? '')) throw new Error('לכפתור צריך קישור')
    body.callToAction = cta === 'CALL' ? { actionType: 'CALL' } : { actionType: cta, url: ctaUrl }
  }
  if (type !== 'STANDARD') {
    const t = String(title ?? '').trim()
    if (!t) throw new Error(type === 'OFFER' ? 'כתבו כותרת למבצע' : 'כתבו כותרת לאירוע')
    if (t.length > 58) throw new Error('הכותרת ארוכה מ-58 תווים')
    const s = ymd(start), e = ymd(end)
    if (end < start) throw new Error('תאריך הסיום לפני תאריך ההתחלה')
    body.event = { title: t, schedule: { startDate: s, endDate: e } }
  }
  if (type === 'OFFER' && (coupon || terms)) {
    body.offer = { ...(coupon && { couponCode: String(coupon).slice(0, 58) }), ...(terms && { termsConditions: String(terms).slice(0, 5000) }) }
  }
  return body
}

export async function listPosts(tokenRow, path) {
  const d = await call(tokenRow, `${V4}/${path}/localPosts?pageSize=20`)
  return (d.localPosts ?? []).map(p => ({
    name: p.name, type: p.topicType, text: p.summary ?? '', state: p.state, url: p.searchUrl ?? null,
    photo: p.media?.[0]?.googleUrl ?? null, title: p.event?.title ?? null, createdAt: p.createTime,
    start: p.event?.schedule?.startDate ?? null, end: p.event?.schedule?.endDate ?? null,
  }))
}

export const createPost = (tokenRow, path, body) =>
  call(tokenRow, `${V4}/${path}/localPosts`, { method: 'POST', body: JSON.stringify(body) })

// name is the post's own 'accounts/a/locations/l/localPosts/p'; it must belong to this location.
export async function deleteNamed(tokenRow, path, name, kind) {
  if (!name?.startsWith(`${path}/${kind}/`)) throw new Error('לא נמצא')
  return call(tokenRow, `${V4}/${name}`, { method: 'DELETE' })
}

/* ── Photos ────────────────────────────────────────────── */

export const PHOTO_CATEGORIES = ['COVER', 'PROFILE', 'LOGO', 'EXTERIOR', 'INTERIOR', 'PRODUCT', 'FOOD_AND_DRINK', 'TEAMS', 'ADDITIONAL']

export async function listPhotos(tokenRow, path) {
  const d = await call(tokenRow, `${V4}/${path}/media?pageSize=100`)
  return (d.mediaItems ?? []).filter(m => m.mediaFormat === 'PHOTO').map(m => ({
    name: m.name, url: m.googleUrl, thumb: m.thumbnailUrl ?? m.googleUrl,
    category: m.locationAssociation?.category ?? null, createdAt: m.createTime,
    views: m.insights?.viewCount ? Number(m.insights.viewCount) : null,
  }))
}

export function addPhoto(tokenRow, path, { url, category }) {
  if (!PHOTO_CATEGORIES.includes(category)) throw new Error('סוג תמונה לא תקין')
  if (!/^https:\/\/\S+$/.test(url ?? '')) throw new Error('תמונה לא תקינה')
  return call(tokenRow, `${V4}/${path}/media`, {
    method: 'POST', body: JSON.stringify({ mediaFormat: 'PHOTO', locationAssociation: { category }, sourceUrl: url }),
  })
}

/* ── Performance ───────────────────────────────────────── */

const METRICS = {
  BUSINESS_IMPRESSIONS_MOBILE_SEARCH: 'search', BUSINESS_IMPRESSIONS_DESKTOP_SEARCH: 'search',
  BUSINESS_IMPRESSIONS_MOBILE_MAPS: 'maps', BUSINESS_IMPRESSIONS_DESKTOP_MAPS: 'maps',
  CALL_CLICKS: 'calls', WEBSITE_CLICKS: 'website', BUSINESS_DIRECTION_REQUESTS: 'directions',
}
export const PERFORMANCE_KEYS = ['search', 'maps', 'calls', 'website', 'directions']

// Daily views and actions for the last `days` days → { days: [{ date, search, maps, calls, website, directions }], totals }.
export async function performance(tokenRow, path, days) {
  const id = path.slice(path.indexOf('locations/'))
  // Google's figures run a few days behind; ask up to yesterday.
  const end = new Date(Date.now() - 86_400_000), start = new Date(end.getTime() - (days - 1) * 86_400_000)
  const range = (k, d) => `dailyRange.${k}_date.year=${d.getUTCFullYear()}&dailyRange.${k}_date.month=${d.getUTCMonth() + 1}&dailyRange.${k}_date.day=${d.getUTCDate()}`
  const qs = Object.keys(METRICS).map(m => `dailyMetrics=${m}`).join('&')
  const d = await call(tokenRow, `https://businessprofileperformance.googleapis.com/v1/${id}:fetchMultiDailyMetricsTimeSeries?${qs}&${range('start', start)}&${range('end', end)}`)

  const byDate = {}
  for (const multi of d.multiDailyMetricTimeSeries ?? []) {
    for (const series of multi.dailyMetricTimeSeries ?? []) {
      const key = METRICS[series.dailyMetric]
      if (!key) continue
      for (const v of series.timeSeries?.datedValues ?? []) {
        const date = `${v.date.year}-${String(v.date.month).padStart(2, '0')}-${String(v.date.day).padStart(2, '0')}`
        byDate[date] ??= { date, search: 0, maps: 0, calls: 0, website: 0, directions: 0 }
        byDate[date][key] += Number(v.value ?? 0)
      }
    }
  }
  const list = Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date))
  const totals = Object.fromEntries(PERFORMANCE_KEYS.map(k => [k, list.reduce((s, r) => s + r[k], 0)]))
  return { days: list, totals }
}
