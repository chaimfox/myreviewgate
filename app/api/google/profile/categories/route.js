import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { searchCategories } from '@/lib/google'
import { profileTarget, googleError } from '@/lib/profileTarget'

export const dynamic = 'force-dynamic'

// GET /api/google/profile/categories?q=&locationId= — Google categories whose Hebrew name matches.
export async function GET(req) {
  const params = new URL(req.url).searchParams
  const q = (params.get('q') ?? '').trim().slice(0, 60)
  if (q.length < 2) return NextResponse.json({ categories: [] })

  const supabase = createRouteHandlerClient({ cookies })
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const t = await profileTarget(supabase, user.id, params.get('locationId'))
  if (t.error) return NextResponse.json({ error: t.error }, { status: t.status })

  try {
    return NextResponse.json({ categories: await searchCategories(t.tokenRow, q) })
  } catch (e) {
    console.error('google category search failed', e)
    return NextResponse.json({ error: googleError(e) }, { status: 502 })
  }
}
