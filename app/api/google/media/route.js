import { NextResponse } from 'next/server'
import { randomUUID } from 'crypto'
import { svc } from '@/lib/google'
import { routeTarget } from '@/lib/profileTarget'

export const dynamic = 'force-dynamic'
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png' }

// POST /api/google/media (multipart: file) → { url } — Google fetches post and profile photos from a public URL.
export async function POST(req) {
  const form = await req.formData()
  const t = await routeTarget(form.get('locationId') || null)
  if (t.error) return NextResponse.json({ error: t.error }, { status: t.status })

  const file = form.get('file')
  if (!file || typeof file === 'string') return NextResponse.json({ error: 'לא נבחרה תמונה' }, { status: 400 })
  if (!TYPES[file.type]) return NextResponse.json({ error: 'רק תמונות JPG או PNG' }, { status: 400 })
  if (file.size < 10_240) return NextResponse.json({ error: 'התמונה קטנה מדי (מינימום 10KB)' }, { status: 400 })
  if (file.size > 5_242_880) return NextResponse.json({ error: 'התמונה גדולה מ-5MB' }, { status: 400 })

  const path = `${t.access.storeId}/${randomUUID()}.${TYPES[file.type]}`
  const db = svc()
  const { error } = await db.storage.from('gbp-media').upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type })
  if (error) {
    console.error('gbp media upload failed', error)
    return NextResponse.json({ error: 'העלאת התמונה נכשלה' }, { status: 500 })
  }
  return NextResponse.json({ url: db.storage.from('gbp-media').getPublicUrl(path).data.publicUrl })
}
