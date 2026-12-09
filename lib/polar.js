import { createHmac, timingSafeEqual } from 'crypto'

const API = process.env.POLAR_API_URL || 'https://api.polar.sh/v1'

async function polar(path, body) {
  const res = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.POLAR_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`Polar ${path} ${res.status}: ${JSON.stringify(json).slice(0, 300)}`)
  return json
}

// 3+ businesses get the ₪99 product, fewer the ₪130 one.
export const productFor = (seats) =>
  seats >= 3 && process.env.POLAR_PRODUCT_ID_3PLUS ? process.env.POLAR_PRODUCT_ID_3PLUS : process.env.POLAR_PRODUCT_ID

export async function createCheckout({ store, userId, email, origin }) {
  const seats = Math.max(1, store.max_locations || 1)
  const { url } = await polar('/checkouts/', {
    products: [productFor(seats)],
    seats,
    customer_email: email || undefined,
    external_customer_id: userId,
    metadata: { store_id: store.id },
    success_url: `${origin}/dashboard?paid=1`,
  })
  return url
}

// Seat pricing makes the customer a team, so the portal session is opened as its owner member.
export async function portalUrl(customerId) {
  const res = await fetch(`${API}/members/?customer_id=${customerId}`, {
    headers: { Authorization: `Bearer ${process.env.POLAR_ACCESS_TOKEN}` }, cache: 'no-store',
  })
  const { items = [] } = await res.json().catch(() => ({}))
  const member = items.find(m => m.role === 'owner') ?? items[0]
  const { customer_portal_url } = await polar('/customer-sessions/', member
    ? { customer_id: customerId, member_id: member.id }
    : { customer_id: customerId })
  return customer_portal_url
}

// Standard Webhooks: HMAC-SHA256 over "id.timestamp.body". Polar keys it with the secret's UTF-8 bytes.
export function verifyWebhook(headers, body, secret = process.env.POLAR_WEBHOOK_SECRET) {
  const id = headers.get('webhook-id'), ts = headers.get('webhook-timestamp'), sigs = headers.get('webhook-signature')
  if (!id || !ts || !sigs || !secret) return false
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false
  const keys = [Buffer.from(secret, 'utf8')]
  if (secret.startsWith('whsec_')) keys.push(Buffer.from(secret.slice(6), 'base64'))
  const given = sigs.split(' ').map(s => s.split(',')[1]).filter(Boolean).map(s => Buffer.from(s, 'base64'))
  return keys.some(key => {
    const want = createHmac('sha256', key).update(`${id}.${ts}.${body}`).digest()
    return given.some(g => g.length === want.length && timingSafeEqual(g, want))
  })
}

// Polar subscription status -> stores.billing_status
export function billingStatus(sub) {
  if (['active', 'trialing'].includes(sub.status)) return 'active'
  if (['past_due', 'incomplete'].includes(sub.status)) return 'overdue'
  return 'canceled'
}

