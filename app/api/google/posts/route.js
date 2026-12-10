import { NextResponse } from 'next/server'
import { routeTarget, googleError } from '@/lib/profileTarget'
import { listPosts, createPost, deleteNamed, postBody } from '@/lib/gbp'

export const dynamic = 'force-dynamic'
const fail = (e, what) => { console.error(what, e); return NextResponse.json({ error: googleError(e) }, { status: 502 }) }

// GET /api/google/posts?locationId= — the location's recent posts on Google.
export async function GET(req) {
  const t = await routeTarget(new URL(req.url).searchParams.get('locationId'))
  if (t.error) return NextResponse.json({ error: t.error }, { status: t.status })
  try { return NextResponse.json({ posts: await listPosts(t.tokenRow, t.path) }) }
  catch (e) { return fail(e, 'google posts list failed') }
}

// POST /api/google/posts { locationId, type, text, photoUrl?, cta?, ctaUrl?, title?, start?, end?, coupon?, terms? }
export async function POST(req) {
  const input = await req.json()
  const t = await routeTarget(input.locationId)
  if (t.error) return NextResponse.json({ error: t.error }, { status: t.status })
  let body
  try { body = postBody(input) } catch (e) { return NextResponse.json({ error: e.message }, { status: 400 }) }
  try {
    const post = await createPost(t.tokenRow, t.path, body)
    return NextResponse.json({ ok: true, state: post.state ?? null })
  } catch (e) { return fail(e, 'google post create failed') }
}

// DELETE /api/google/posts { locationId, name }
export async function DELETE(req) {
  const { locationId, name } = await req.json()
  const t = await routeTarget(locationId)
  if (t.error) return NextResponse.json({ error: t.error }, { status: t.status })
  try { await deleteNamed(t.tokenRow, t.path, name, 'localPosts'); return NextResponse.json({ ok: true }) }
  catch (e) { return fail(e, 'google post delete failed') }
}
