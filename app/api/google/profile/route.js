import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { svc, readLocation, googleLocationPatch, patchLocation } from '@/lib/google'
import { profileTarget, googleError } from '@/lib/profileTarget'
import { upcomingHolidays } from '@/lib/holidays'

export const dynamic = 'force-dynamic'

async function target(req, locationId) {
  const supabase = createRouteHandlerClient({ cookies })
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Unauthorized', status: 401 }
  return profileTarget(supabase, user.id, locationId)
}

// GET /api/google/profile?locationId= — the location's details as Google shows them now.
export async function GET(req) {
  const t = await target(req, new URL(req.url).searchParams.get('locationId'))
  if (t.error) return NextResponse.json({ error: t.error }, { status: t.status })
  try {
    return NextResponse.json({ ...(await readLocation(t.tokenRow, t.path)), holidays: upcomingHolidays(180) })
  } catch (e) {
    console.error('google profile read failed', t.path, e)
    return NextResponse.json({ error: googleError(e) }, { status: 502 })
  }
}

// POST /api/google/profile { locationId?, hours?, specialHours?, phone?, website?, description?, categories? }
export async function POST(req) {
  const input = await req.json()
  const t = await target(req, input.locationId)
  if (t.error) return NextResponse.json({ error: t.error }, { status: t.status })

  let patch
  try { patch = googleLocationPatch(input) }
  catch (e) { return NextResponse.json({ error: e.message }, { status: 400 }) }

  try {
    await patchLocation(t.tokenRow, t.path, patch)
  } catch (e) {
    console.error('google profile update failed', t.path, e)
    return NextResponse.json({ error: googleError(e) }, { status: 502 })
  }
  // The AI signs replies with the branch phone; keep it the same as Google's.
  if (input.phone !== undefined && t.locationId) {
    const { error } = await svc().from('locations').update({ phone: input.phone }).eq('id', t.locationId)
    if (error) console.error('branch phone save failed after Google update', t.locationId, error)
  }
  return NextResponse.json({ ok: true })
}
