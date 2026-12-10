import Anthropic from '@anthropic-ai/sdk'
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { profileTarget } from '@/lib/profileTarget'
import { svc } from '@/lib/google'

export const dynamic = 'force-dynamic'

const SYSTEM = `You write the "From the business" description for a Google Business Profile.

Rules:
- Hebrew, unless the notes are written in another language.
- 400 to 700 characters. Plain text, no emojis, no hashtags, no links, no phone numbers.
- Describe what the business offers, what makes it special and who it is for, using only facts from the notes and the current description. Never invent awards, prices, years or claims.
- No promotional shouting ("הכי טוב בעיר!", "מבצע!"), Google rejects it.
- Output only the description.`

const POST_SYSTEM = `You write a short Google Business Profile post (update, offer or event) for a local business.

Rules:
- Hebrew, unless the notes are written in another language.
- 150 to 400 characters. Friendly and concrete. At most one emoji. No hashtags, no links, no phone numbers.
- Use only facts from the owner's notes. Never invent prices, dates, discounts or claims.
- Output only the post text.`

// POST /api/google/profile/describe { locationId?, notes, current, categories, kind: 'description' | 'post' } → { description }
export async function POST(req) {
  const { locationId, notes, current, categories, kind } = await req.json()
  const isPost = kind === 'post'
  const supabase = createRouteHandlerClient({ cookies })
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const t = await profileTarget(supabase, user.id, locationId)
  if (t.error) return NextResponse.json({ error: t.error }, { status: t.status })
  if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ error: 'ה-AI לא זמין כרגע' }, { status: 503 })

  // Shares the store's daily AI cap with review drafts.
  const db = svc()
  const { count, error: capErr } = await db.from('ai_drafts').select('*', { count: 'exact', head: true })
    .eq('store_id', t.access.storeId).gte('created_at', new Date(Date.now() - 86_400_000).toISOString())
  if (capErr) return NextResponse.json({ error: 'ה-AI לא זמין כרגע, נסו שוב' }, { status: 503 })
  if (count >= 500) return NextResponse.json({ error: 'הגעתם למכסת ה-AI היומית, נסו שוב מחר' }, { status: 429 })
  await db.from('ai_drafts').insert({ store_id: t.access.storeId })

  try {
    const msg = await new Anthropic().beta.messages.create({
      model: 'claude-sonnet-5-5',
      max_tokens: 1024,
      output_config: { effort: 'low' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: isPost ? POST_SYSTEM : SYSTEM,
      messages: [{ role: 'user', content: `Business: ${t.storeName ?? ''}${t.branchName ? `\nBranch: ${t.branchName}` : ''}
Categories: ${String(categories ?? '').slice(0, 300) || '-'}
${isPost ? 'Current draft' : 'Current description'}: ${String(current ?? '').slice(0, 1000) || '-'}
Owner's notes: ${String(notes ?? '').slice(0, 1500) || '-'}` }],
    })
    const description = msg.content.filter(b => b.type === 'text').map(b => b.text).join('').trim().slice(0, isPost ? 1500 : 750)
    if (msg.stop_reason === 'refusal' || !description) return NextResponse.json({ error: 'לא הצלחנו לנסח טקסט' }, { status: 422 })
    return NextResponse.json({ description })
  } catch (e) {
    console.error('ai description failed', e)
    return NextResponse.json({ error: 'ה-AI לא זמין כרגע, נסו שוב' }, { status: 502 })
  }
}
