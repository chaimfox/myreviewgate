import { NextResponse } from 'next/server'
import { svc } from '@/lib/google'
import { routeTarget, googleError } from '@/lib/profileTarget'
import { performance, PERFORMANCE_KEYS } from '@/lib/gbp'
import { storeAccess, isActive } from '@/lib/access'

export const dynamic = 'force-dynamic'
const RANGES = [7, 30, 90, 180]

// GET /api/google/performance?locationId=&days=30 — daily views and actions from Google (read live, never stored).
// ?all=1 on a chain: totals per branch, for comparing them.
export async function GET(req) {
  const p = new URL(req.url).searchParams
  const days = RANGES.includes(Number(p.get('days'))) ? Number(p.get('days')) : 30

  if (p.get('all') === '1') {
    const { createRouteHandlerClient } = await import('@supabase/auth-helpers-nextjs')
    const { cookies } = await import('next/headers')
    const supabase = createRouteHandlerClient({ cookies })
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const access = await storeAccess(supabase, user.id)
    // Comparing branches is for the chain owner; a branch manager sees only their branch.
    if (!access || access.locationId) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    if (!isActive(access)) return NextResponse.json({ error: 'החשבון אינו פעיל' }, { status: 403 })
    const db = svc()
    const [{ data: tokenRow }, { data: branches }] = await Promise.all([
      db.from('google_oauth_tokens').select('*').eq('store_id', access.storeId).maybeSingle(),
      db.from('locations').select('id, name, google_location_name').eq('store_id', access.storeId).not('google_location_name', 'is', null),
    ])
    if (!tokenRow) return NextResponse.json({ error: 'חשבון Google לא מחובר' }, { status: 400 })
    const rows = []
    for (let i = 0; i < (branches ?? []).length; i += 4) {
      rows.push(...await Promise.all(branches.slice(i, i + 4).map(async b => {
        try { return { id: b.id, name: b.name, ...(await performance(tokenRow, b.google_location_name, days)).totals } }
        catch (e) { return { id: b.id, name: b.name, error: googleError(e) } }
      })))
    }
    return NextResponse.json({ days, branches: rows, keys: PERFORMANCE_KEYS })
  }

  const t = await routeTarget(p.get('locationId'))
  if (t.error) return NextResponse.json({ error: t.error }, { status: t.status })
  try { return NextResponse.json({ range: days, ...(await performance(t.tokenRow, t.path, days)) }) }
  catch (e) { console.error('google performance failed', e); return NextResponse.json({ error: googleError(e) }, { status: 502 }) }
}
