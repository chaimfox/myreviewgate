import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { svc } from '@/lib/google'
import { createCheckout } from '@/lib/polar'

export async function POST(req) {
  const { data: { user } } = await createRouteHandlerClient({ cookies }).auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: store } = await svc().from('stores').select('id, max_locations, owner_email').eq('user_id', user.id).maybeSingle()
  if (!store) return NextResponse.json({ error: 'לא נמצא עסק' }, { status: 404 })

  try {
    const url = await createCheckout({ store, userId: user.id, email: store.owner_email || user.email, origin: new URL(req.url).origin })
    return NextResponse.json({ url })
  } catch (e) {
    console.error('polar checkout failed', store.id, e.message)
    return NextResponse.json({ error: 'לא הצלחנו לפתוח את עמוד התשלום, נסו שוב' }, { status: 502 })
  }
}
