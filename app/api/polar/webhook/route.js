import { NextResponse } from 'next/server'
import { svc } from '@/lib/google'
import { verifyWebhook, billingStatus } from '@/lib/polar'

export async function POST(req) {
  const body = await req.text()
  if (!verifyWebhook(req.headers, body)) return NextResponse.json({ error: 'bad signature' }, { status: 403 })

  const { type, data } = JSON.parse(body)
  if (!type?.startsWith('subscription.')) return NextResponse.json({ ok: true })

  const db = svc()
  const storeId = data.metadata?.store_id
  const update = {
    billing_status: billingStatus(data),
    polar_subscription_id: data.id,
    polar_customer_id: data.customer_id ?? null,
    billing_cycle: data.recurring_interval === 'year' ? 'annual' : 'monthly',
    next_billing_date: data.current_period_end ? data.current_period_end.slice(0, 10) : null,
  }

  const q = db.from('stores').update(update)
  const { data: rows, error } = await (storeId ? q.eq('id', storeId) : q.eq('polar_subscription_id', data.id)).select('id')
  if (error) {
    console.error('polar webhook update failed', type, data.id, error)
    return NextResponse.json({ error: 'db' }, { status: 500 })
  }
  if (!rows?.length) console.error('polar webhook: no store for', type, data.id, storeId)
  return NextResponse.json({ ok: true })
}
