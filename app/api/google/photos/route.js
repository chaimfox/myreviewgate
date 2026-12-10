import { NextResponse } from 'next/server'
import { routeTarget, googleError } from '@/lib/profileTarget'
import { listPhotos, addPhoto, deleteNamed } from '@/lib/gbp'

export const dynamic = 'force-dynamic'
const fail = (e, what) => { console.error(what, e); return NextResponse.json({ error: googleError(e) }, { status: 502 }) }

// GET /api/google/photos?locationId= — the photos on the location's profile.
export async function GET(req) {
  const t = await routeTarget(new URL(req.url).searchParams.get('locationId'))
  if (t.error) return NextResponse.json({ error: t.error }, { status: t.status })
  try { return NextResponse.json({ photos: await listPhotos(t.tokenRow, t.path) }) }
  catch (e) { return fail(e, 'google photos list failed') }
}

// POST /api/google/photos { locationId, url, category }
export async function POST(req) {
  const { locationId, url, category } = await req.json()
  const t = await routeTarget(locationId)
  if (t.error) return NextResponse.json({ error: t.error }, { status: t.status })
  try { await addPhoto(t.tokenRow, t.path, { url, category }); return NextResponse.json({ ok: true }) }
  catch (e) { return e.message.startsWith('Google') || e.reconnect ? fail(e, 'google photo add failed') : NextResponse.json({ error: e.message }, { status: 400 }) }
}

// DELETE /api/google/photos { locationId, name }
export async function DELETE(req) {
  const { locationId, name } = await req.json()
  const t = await routeTarget(locationId)
  if (t.error) return NextResponse.json({ error: t.error }, { status: t.status })
  try { await deleteNamed(t.tokenRow, t.path, name, 'media'); return NextResponse.json({ ok: true }) }
  catch (e) { return fail(e, 'google photo delete failed') }
}
