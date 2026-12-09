import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { svc } from '@/lib/google'
import { portalUrl } from '@/lib/polar'

export async function POST() {
  const { data: { user } } = await createRouteHandlerClient({ cookies }).auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: store } = await svc().from('stores').select('id, polar_customer_id').eq('user_id', user.id).maybeSingle()
  if (!store?.polar_customer_id) return NextResponse.json({ error: 'אין מנוי פעיל' }, { status: 404 })

  try {
    return NextResponse.json({ url: await portalUrl(store.polar_customer_id) })
  } catch (e) {
    console.error('polar portal failed', store.id, e.message)
    return NextResponse.json({ error: 'לא הצלחנו לפתוח את ניהול המנוי, נסו שוב' }, { status: 502 })
  }
}
