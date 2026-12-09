import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createHmac } from 'crypto'
import { fakeDb } from './fakeDb'

let db, user
const SECRET = 'whsec_testsecret123'
process.env.POLAR_WEBHOOK_SECRET = SECRET
process.env.POLAR_PRODUCT_ID = 'p130'
process.env.POLAR_PRODUCT_ID_3PLUS = 'p99'
process.env.POLAR_ACCESS_TOKEN = 'tok'

vi.mock('next/headers', () => ({ cookies: () => ({}) }))
vi.mock('@/lib/google', () => ({ svc: () => db }))
vi.mock('@supabase/auth-helpers-nextjs', () => ({
  createRouteHandlerClient: () => ({ auth: { getUser: async () => ({ data: { user } }) } }),
}))

const { verifyWebhook, billingStatus, productFor } = await import('../lib/polar.js')
const webhook = (await import('../app/api/polar/webhook/route.js')).POST
const checkout = (await import('../app/api/billing/checkout/route.js')).POST

function signed(payload, secret = SECRET) {
  const body = JSON.stringify(payload), id = 'msg_1', ts = String(Math.floor(Date.now() / 1000))
  const sig = createHmac('sha256', Buffer.from(secret, 'utf8')).update(`${id}.${ts}.${body}`).digest('base64')
  return { headers: new Headers({ 'webhook-id': id, 'webhook-timestamp': ts, 'webhook-signature': `v1,${sig}` }), text: async () => body, body }
}

beforeEach(() => {
  user = { id: 'u1', email: 'o@example.com' }
  db = fakeDb({ stores: [{ id: 's1', user_id: 'u1', max_locations: 3, billing_status: 'pending_payment', owner_email: 'o@example.com' }] })
})

describe('Polar billing', () => {
  it('accepts only correctly signed webhooks', () => {
    const r = signed({ a: 1 })
    expect(verifyWebhook(r.headers, r.body)).toBe(true)
    const bad = signed({ a: 1 }, 'whsec_other')
    expect(verifyWebhook(bad.headers, bad.body)).toBe(false)
    expect(verifyWebhook(new Headers(), r.body)).toBe(false)
  })

  it('maps subscription states', () => {
    expect(billingStatus({ status: 'active' })).toBe('active')
    expect(billingStatus({ status: 'past_due' })).toBe('overdue')
    expect(billingStatus({ status: 'canceled' })).toBe('canceled')
  })

  it('picks the ₪99 product from 3 businesses', () => {
    expect(productFor(2)).toBe('p130')
    expect(productFor(3)).toBe('p99')
  })

  it('opens the store when the subscription turns active, and locks it when revoked', async () => {
    const sub = { id: 'sub_1', status: 'active', customer_id: 'cus_1', metadata: { store_id: 's1' }, current_period_end: '2027-01-09T00:00:00Z', recurring_interval: 'month' }
    expect((await webhook(signed({ type: 'subscription.active', data: sub }))).status).toBe(200)
    expect(db.tables.stores[0]).toMatchObject({ billing_status: 'active', polar_subscription_id: 'sub_1', polar_customer_id: 'cus_1', next_billing_date: '2027-01-09' })

    await webhook(signed({ type: 'subscription.revoked', data: { ...sub, status: 'canceled', metadata: {} } }))
    expect(db.tables.stores[0].billing_status).toBe('canceled')
  })

  it('rejects an unsigned webhook without touching the store', async () => {
    const r = signed({ type: 'subscription.active', data: { id: 'x', status: 'active', metadata: { store_id: 's1' } } })
    r.headers.set('webhook-signature', 'v1,AAAA')
    expect((await webhook(r)).status).toBe(403)
    expect(db.tables.stores[0].billing_status).toBe('pending_payment')
  })

  it('opens a checkout for the owner with their business count', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ url: 'https://polar.sh/checkout/x' }) }))
    vi.stubGlobal('fetch', fetchMock)
    const res = await checkout({ url: 'https://myreviewgate.com/api/billing/checkout' })
    expect(await res.json()).toEqual({ url: 'https://polar.sh/checkout/x' })
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(sent).toMatchObject({ products: ['p99'], seats: 3, external_customer_id: 'u1', metadata: { store_id: 's1' }, success_url: 'https://myreviewgate.com/dashboard?paid=1' })
    vi.unstubAllGlobals()
  })
})
