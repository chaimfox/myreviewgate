'use client'

import { useCallback, useEffect, useState } from 'react'
import { RefreshCw, Trash2, Upload, Eye } from 'lucide-react'
import ConfirmDialog from '@/components/ConfirmDialog'
import { uploadPhoto } from '@/lib/uploadPhoto'

const CATS = [
  ['ADDITIONAL', 'כללי'], ['EXTERIOR', 'חזית'], ['INTERIOR', 'פנים העסק'], ['PRODUCT', 'מוצרים'],
  ['FOOD_AND_DRINK', 'אוכל ושתייה'], ['TEAMS', 'צוות'], ['COVER', 'תמונת נושא'], ['LOGO', 'לוגו'], ['PROFILE', 'תמונת פרופיל'],
]
const CAT_LABEL = Object.fromEntries(CATS)

// The photos on the location's Google profile: browse, add (by category) and remove.
export default function GooglePhotos({ locationId }) {
  const [photos, setPhotos]   = useState(null)
  const [error, setError]     = useState('')
  const [notice, setNotice]   = useState('')
  const [category, setCategory] = useState('ADDITIONAL')
  const [filter, setFilter]   = useState('')
  const [busy, setBusy]       = useState(false)
  const [ask, setAsk]         = useState(null)

  const qs = locationId ? `?locationId=${locationId}` : ''
  const load = useCallback(async () => {
    setPhotos(null)
    try {
      const res = await fetch(`/api/google/photos${qs}`, { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      setPhotos(json.photos)
    } catch (e) { setError(e.message || 'לא הצלחנו לטעון תמונות'); setPhotos([]) }
  }, [qs])
  useEffect(() => { load() }, [load])

  async function add(files) {
    if (!files?.length) return
    setBusy(true); setError(''); setNotice('')
    let done = 0
    for (const file of [...files].slice(0, 10)) {
      try {
        const url = await uploadPhoto(file, locationId)
        const res = await fetch('/api/google/photos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ locationId, url, category }) })
        const json = await res.json()
        if (!res.ok) throw new Error(json.error)
        done++
      } catch (e) { setError(`${file.name}: ${e.message}`) }
    }
    setBusy(false)
    if (done) setNotice(`${done} ${done === 1 ? 'תמונה נשלחה' : 'תמונות נשלחו'} ל-Google. ייתכן שיעברו כמה דקות עד שיופיעו.`)
    load()
  }

  async function remove(name) {
    setError('')
    const res = await fetch('/api/google/photos', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ locationId, name }) })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) setError(json.error || 'המחיקה נכשלה')
    load()
  }

  const shown = (photos ?? []).filter(p => !filter || p.category === filter)

  return (
    <div className="flex flex-col gap-4">
      <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100 flex flex-wrap items-center gap-3">
        <span className="text-sm font-bold text-slate-700">הוספת תמונות</span>
        <select value={category} onChange={e => setCategory(e.target.value)} className="border border-slate-200 rounded-xl px-3 py-2 text-sm">
          {CATS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        <label className={`flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-white text-sm font-bold px-4 py-2 rounded-xl cursor-pointer transition ${busy ? 'opacity-60 pointer-events-none' : ''}`}>
          <Upload size={15}/> {busy ? 'מעלה…' : 'בחירת קבצים'}
          <input type="file" accept="image/jpeg,image/png" multiple className="hidden" onChange={e => { add(e.target.files); e.target.value = '' }} />
        </label>
        <span className="text-xs text-slate-400">JPG או PNG, 10KB עד 5MB, לפחות 250×250. תמונות עוברות בדיקה של Google.</span>
      </div>

      {(error || notice) && (
        <p className={`text-sm rounded-xl px-4 py-2.5 ${error ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-700'}`}>{error || notice}</p>
      )}

      <div className="flex flex-wrap gap-2">
        {[['', 'הכל'], ...CATS].map(([id, label]) => {
          const n = (photos ?? []).filter(p => !id || p.category === id).length
          if (id && !n) return null
          return (
            <button key={id} onClick={() => setFilter(id)}
              className={`text-xs font-bold px-3 py-1.5 rounded-full border ${filter === id ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200'}`}>
              {label} ({n})
            </button>
          )
        })}
      </div>

      {photos === null ? <div className="flex justify-center py-16"><RefreshCw size={22} className="animate-spin text-amber-500"/></div>
        : !shown.length ? <p className="text-sm text-slate-400 text-center py-16 bg-white rounded-2xl border border-slate-100">אין תמונות</p>
        : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {shown.map(p => (
              <div key={p.name} className="group relative rounded-xl overflow-hidden bg-slate-100 aspect-square">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.thumb} alt="" className="w-full h-full object-cover" loading="lazy" />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-2 flex items-end justify-between text-white text-xs">
                  <span>{CAT_LABEL[p.category] ?? ''}</span>
                  {p.views != null && <span className="flex items-center gap-1"><Eye size={11}/>{p.views.toLocaleString('he-IL')}</span>}
                </div>
                <button onClick={() => setAsk({ text: 'למחוק את התמונה מפרופיל Google? אי אפשר לבטל.', confirmLabel: 'מחיקה', action: () => remove(p.name) })}
                  className="absolute top-2 left-2 bg-white/90 rounded-full p-1.5 text-slate-600 hover:text-red-600 opacity-0 group-hover:opacity-100 transition">
                  <Trash2 size={14}/>
                </button>
              </div>
            ))}
          </div>
        )}

      <ConfirmDialog ask={ask} onClose={() => setAsk(null)} />
    </div>
  )
}
