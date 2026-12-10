'use client'

import { useCallback, useEffect, useState } from 'react'
import { RefreshCw, Sparkles, Trash2, ImagePlus, X, ExternalLink } from 'lucide-react'
import ConfirmDialog from '@/components/ConfirmDialog'
import { uploadPhoto } from '@/lib/uploadPhoto'

const TYPES = [['STANDARD', 'עדכון'], ['OFFER', 'מבצע'], ['EVENT', 'אירוע']]
const CTAS = [['', 'בלי כפתור'], ['LEARN_MORE', 'מידע נוסף'], ['BOOK', 'הזמנת מקום'], ['ORDER', 'הזמנה'], ['SHOP', 'לקנייה'], ['SIGN_UP', 'הרשמה'], ['CALL', 'התקשרו']]
const TYPE_LABEL = Object.fromEntries(TYPES)
const STATE = { LIVE: ['פורסם', 'text-emerald-600 bg-emerald-50'], PROCESSING: ['בבדיקה של Google', 'text-amber-700 bg-amber-50'], REJECTED: ['נדחה ע״י Google', 'text-red-600 bg-red-50'] }
const WORKERS = 4
const empty = { type: 'STANDARD', text: '', photoUrl: '', cta: '', ctaUrl: '', title: '', start: '', end: '', coupon: '', terms: '' }
const fmt = d => d ? `${d.day}.${d.month}.${d.year}` : ''

// Google posts: write one (with AI help and a photo), publish to one location or many branches, and see recent ones.
export default function GooglePosts({ isChain, linked, locationId }) {
  const [post, setPost]       = useState(empty)
  const [picked, setPicked]   = useState(() => new Set(isChain ? linked.map(l => l.id) : []))
  const [viewId, setViewId]   = useState(locationId)
  const [posts, setPosts]     = useState(null)
  const [listErr, setListErr] = useState('')
  const [error, setError]     = useState('')
  const [notes, setNotes]     = useState('')
  const [aiBusy, setAiBusy]   = useState(false)
  const [upBusy, setUpBusy]   = useState(false)
  const [running, setRunning] = useState(false)
  const [results, setResults] = useState(null)
  const [ask, setAsk]         = useState(null)

  const qs = viewId ? `?locationId=${viewId}` : ''
  const load = useCallback(async () => {
    setPosts(null); setListErr('')
    try {
      const res = await fetch(`/api/google/posts${qs}`, { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      setPosts(json.posts)
    } catch (e) { setListErr(e.message || 'לא הצלחנו לטעון פוסטים'); setPosts([]) }
  }, [qs])
  useEffect(() => { load() }, [load])

  const set = p => setPost(x => ({ ...x, ...p }))

  async function aiWrite() {
    setAiBusy(true); setError('')
    try {
      const res = await fetch('/api/google/profile/describe', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'post', locationId: isChain ? [...picked][0] : locationId, notes: `${TYPE_LABEL[post.type]}. ${post.title} ${notes}`, current: post.text }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      set({ text: json.description })
    } catch (e) { setError(e.message) } finally { setAiBusy(false) }
  }

  async function pickPhoto(file) {
    if (!file) return
    setUpBusy(true); setError('')
    try { set({ photoUrl: await uploadPhoto(file, isChain ? [...picked][0] : locationId) }) }
    catch (e) { setError(e.message) } finally { setUpBusy(false) }
  }

  // One request per branch, a few at a time; each branch gets its own result.
  async function publish() {
    setRunning(true); setError('')
    const targets = isChain ? linked.filter(l => picked.has(l.id)).map(l => l.id) : [locationId]
    const out = {}
    const queue = [...targets]
    const send = async (id) => {
      try {
        const res = await fetch('/api/google/posts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...post, locationId: id }) })
        const json = await res.json()
        out[id ?? 'one'] = res.ok ? { ok: true } : { error: json.error }
      } catch { out[id ?? 'one'] = { error: 'שגיאת רשת' } }
      setResults({ ...out })
    }
    await Promise.all(Array.from({ length: Math.min(WORKERS, queue.length) }, async () => { while (queue.length) await send(queue.shift()) }))
    setRunning(false)
    const failed = Object.values(out).filter(r => r.error)
    if (!failed.length) { setPost(empty); setNotes('') }
    if (failed.length === targets.length) setError(failed[0].error)
    load()
  }

  async function remove(name) {
    const res = await fetch('/api/google/posts', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ locationId: viewId, name }) })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) setListErr(json.error || 'המחיקה נכשלה')
    load()
  }

  const input = 'w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-amber-400'
  const count = isChain ? picked.size : 1

  return (
    <div className="grid lg:grid-cols-2 gap-4 items-start">
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 flex flex-col gap-4">
        <h3 className="font-black text-slate-800">פוסט חדש</h3>

        <div className="flex gap-2">
          {TYPES.map(([id, label]) => (
            <button key={id} onClick={() => set({ type: id })}
              className={`flex-1 py-2 rounded-xl text-sm font-bold border transition ${post.type === id ? 'bg-amber-500 border-amber-500 text-white' : 'border-slate-200 text-slate-600'}`}>
              {label}
            </button>
          ))}
        </div>

        {post.type !== 'STANDARD' && (
          <>
            <input value={post.title} onChange={e => set({ title: e.target.value })} maxLength={58} className={input}
              placeholder={post.type === 'OFFER' ? 'כותרת המבצע, למשל: 1+1 על כל הקינוחים' : 'שם האירוע'} />
            <div className="flex gap-2 items-center text-sm text-slate-500">
              <input type="date" value={post.start} onChange={e => set({ start: e.target.value })} className={input} />
              עד
              <input type="date" value={post.end} onChange={e => set({ end: e.target.value })} className={input} />
            </div>
          </>
        )}

        <div>
          <textarea value={post.text} onChange={e => set({ text: e.target.value })} rows={5} maxLength={1500} className={input}
            placeholder="מה רוצים לספר ללקוחות?" />
          <p className="text-xs text-slate-400 text-left" dir="ltr">{post.text.length}/1500</p>
        </div>

        <div className="bg-amber-50/60 border border-amber-100 rounded-xl p-3 flex flex-col gap-2">
          <p className="text-xs font-bold text-amber-700 flex items-center gap-1"><Sparkles size={12}/> ניסוח עם AI</p>
          <input value={notes} onChange={e => setNotes(e.target.value)} className={input} placeholder="על מה הפוסט? למשל: מנה חדשה בתפריט, ניוקי בטטה" />
          <button onClick={aiWrite} disabled={aiBusy} className="self-start bg-amber-500 hover:bg-amber-400 text-white text-sm font-bold px-4 py-2 rounded-xl disabled:opacity-60">
            {aiBusy ? 'מנסח…' : post.text ? 'שפר את הפוסט' : 'נסח פוסט'}
          </button>
        </div>

        {post.photoUrl ? (
          <div className="relative w-40">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={post.photoUrl} alt="" className="w-40 h-28 object-cover rounded-xl border border-slate-100" />
            <button onClick={() => set({ photoUrl: '' })} className="absolute top-1 left-1 bg-white/90 rounded-full p-1"><X size={13}/></button>
          </div>
        ) : (
          <label className="flex items-center gap-2 text-sm font-bold text-amber-600 cursor-pointer self-start">
            <ImagePlus size={16}/> {upBusy ? 'מעלה…' : 'הוספת תמונה'}
            <input type="file" accept="image/jpeg,image/png" className="hidden" disabled={upBusy} onChange={e => pickPhoto(e.target.files?.[0])} />
          </label>
        )}

        {post.type === 'OFFER' ? (
          <div className="grid grid-cols-2 gap-2">
            <input value={post.coupon} onChange={e => set({ coupon: e.target.value })} className={input} placeholder="קוד קופון (לא חובה)" />
            <input value={post.terms} onChange={e => set({ terms: e.target.value })} className={input} placeholder="תנאים (לא חובה)" />
          </div>
        ) : (
          <div className="flex gap-2">
            <select value={post.cta} onChange={e => set({ cta: e.target.value })} className={input}>
              {CTAS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
            {post.cta && post.cta !== 'CALL' && (
              <input value={post.ctaUrl} onChange={e => set({ ctaUrl: e.target.value })} className={input} dir="ltr" placeholder="https://" />
            )}
          </div>
        )}

        {isChain && (
          <div className="border-t border-slate-100 pt-3">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-bold text-slate-700">לפרסם בסניפים</p>
              <button onClick={() => setPicked(picked.size === linked.length ? new Set() : new Set(linked.map(l => l.id)))} className="text-xs text-amber-600 font-bold">
                {picked.size === linked.length ? 'נקה הכל' : 'בחר הכל'}
              </button>
            </div>
            <div className="flex flex-col gap-1 max-h-48 overflow-y-auto">
              {linked.map(l => {
                const r = results?.[l.id]
                return (
                  <label key={l.id} className="flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" checked={picked.has(l.id)} onChange={e => {
                      const n = new Set(picked); e.target.checked ? n.add(l.id) : n.delete(l.id); setPicked(n)
                    }} />
                    {l.name}
                    {r && <span className={`text-xs mr-auto ${r.ok ? 'text-emerald-600' : 'text-red-500'}`}>{r.ok ? 'פורסם ✓' : r.error}</span>}
                  </label>
                )
              })}
            </div>
          </div>
        )}

        {error && <p className="text-sm text-red-500">{error}</p>}
        {!isChain && results?.one?.ok && !error && <p className="text-sm text-emerald-600">הפוסט נשלח ל-Google ✓</p>}
        <button disabled={running || !count || (!post.text.trim() && post.type === 'STANDARD')}
          onClick={() => setAsk({
            text: isChain ? `לפרסם את הפוסט בפרופיל Google של ${count} סניפים? הוא יהיה גלוי לכולם.` : 'לפרסם את הפוסט בפרופיל Google של העסק? הוא יהיה גלוי לכולם.',
            confirmLabel: 'פרסום', action: publish,
          })}
          className="bg-slate-900 hover:bg-slate-700 text-white font-bold py-3 rounded-xl transition disabled:opacity-40">
          {running ? 'מפרסם…' : isChain ? `פרסום ב-${count} סניפים` : 'פרסום ב-Google'}
        </button>
      </div>

      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-black text-slate-800">פוסטים אחרונים</h3>
          {isChain && (
            <select value={viewId ?? ''} onChange={e => setViewId(e.target.value)} className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm">
              {linked.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          )}
        </div>
        {listErr && <p className="text-sm text-red-500">{listErr}</p>}
        {posts === null ? <div className="flex justify-center py-10"><RefreshCw size={20} className="animate-spin text-amber-500"/></div>
          : !posts.length ? <p className="text-sm text-slate-400 text-center py-10">אין עדיין פוסטים</p>
          : posts.map(p => {
            const [label, cls] = STATE[p.state] ?? [p.state ?? '', 'text-slate-500 bg-slate-50']
            return (
              <div key={p.name} className="flex gap-3 border border-slate-100 rounded-xl p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.photo && <img src={p.photo} alt="" className="w-16 h-16 rounded-lg object-cover flex-shrink-0" />}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 text-xs mb-1">
                    <span className="font-bold text-slate-600">{TYPE_LABEL[p.type] ?? p.type}</span>
                    {label && <span className={`rounded-full px-2 py-0.5 ${cls}`}>{label}</span>}
                    <span className="text-slate-400 mr-auto">{p.createdAt ? new Date(p.createdAt).toLocaleDateString('he-IL') : ''}</span>
                  </div>
                  {p.title && <p className="text-sm font-bold text-slate-800">{p.title} {p.start && <span className="font-normal text-slate-400">· {fmt(p.start)}–{fmt(p.end)}</span>}</p>}
                  <p className="text-sm text-slate-600 line-clamp-3 whitespace-pre-line">{p.text}</p>
                </div>
                <div className="flex flex-col gap-2">
                  {p.url && <a href={p.url} target="_blank" rel="noreferrer" className="text-slate-400 hover:text-amber-600"><ExternalLink size={15}/></a>}
                  <button onClick={() => setAsk({ text: 'למחוק את הפוסט מפרופיל Google? אי אפשר לבטל.', confirmLabel: 'מחיקה', action: () => remove(p.name) })} className="text-slate-400 hover:text-red-500"><Trash2 size={15}/></button>
                </div>
              </div>
            )
          })}
      </div>

      <ConfirmDialog ask={ask} onClose={() => setAsk(null)} />
    </div>
  )
}
