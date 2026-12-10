'use client'

import { useEffect, useState } from 'react'
import { RefreshCw, Search, Map as MapIcon, Phone, Globe, Navigation } from 'lucide-react'

const RANGES = [[7, '7 ימים'], [30, '30 ימים'], [90, '90 ימים'], [180, '180 ימים']]
const KPIS = [
  ['search', 'צפיות בחיפוש', Search], ['maps', 'צפיות במפות', MapIcon],
  ['calls', 'לחיצות לחיוג', Phone], ['website', 'כניסות לאתר', Globe], ['directions', 'בקשות הוראות הגעה', Navigation],
]
const n = v => Number(v ?? 0).toLocaleString('he-IL')

// How the business does on Google: views in search and maps, and what people did, per day or per branch.
export default function GoogleInsights({ locationId, isChain }) {
  const all = isChain && !locationId
  const [days, setDays] = useState(30)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    setData(null); setError('')
    const qs = all ? `all=1&days=${days}` : `days=${days}${locationId ? `&locationId=${locationId}` : ''}`
    fetch(`/api/google/performance?${qs}`, { cache: 'no-store' })
      .then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.error); return j })
      .then(j => live && setData(j))
      .catch(e => live && setError(e.message || 'לא הצלחנו לטעון נתונים מ-Google'))
    return () => { live = false }
  }, [days, locationId, all])

  const views = d => d.search + d.maps
  const actions = d => d.calls + d.website + d.directions

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex bg-white border border-slate-100 rounded-xl p-1 shadow-sm">
          {RANGES.map(([d, label]) => (
            <button key={d} onClick={() => setDays(d)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold ${days === d ? 'bg-amber-500 text-white' : 'text-slate-500'}`}>{label}</button>
          ))}
        </div>
        <p className="text-xs text-slate-400">הנתונים מ-Google מתעדכנים באיחור של כמה ימים</p>
      </div>

      {error && <p className="text-sm rounded-xl px-4 py-3 bg-red-50 text-red-600">{error}</p>}
      {!data && !error && <div className="flex justify-center py-16"><RefreshCw size={22} className="animate-spin text-amber-500"/></div>}

      {data && all && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-slate-500 text-xs border-b border-slate-100">
                <th className="text-right font-semibold p-3">סניף</th>
                {KPIS.map(([k, label]) => <th key={k} className="text-right font-semibold p-3">{label}</th>)}
              </tr>
            </thead>
            <tbody>
              {[...data.branches].sort((a, b) => (b.search + b.maps || 0) - (a.search + a.maps || 0)).map(b => (
                <tr key={b.id} className="border-b border-slate-50 last:border-0">
                  <td className="p-3 font-bold text-slate-800">{b.name}</td>
                  {b.error
                    ? <td colSpan={KPIS.length} className="p-3 text-xs text-red-500">{b.error}</td>
                    : KPIS.map(([k]) => <td key={k} className="p-3 tabular-nums text-slate-700">{n(b[k])}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && !all && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {KPIS.map(([k, label, Icon]) => (
              <div key={k} className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100">
                <p className="text-xs text-slate-400 flex items-center gap-1.5"><Icon size={12}/>{label}</p>
                <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">{n(data.totals[k])}</p>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-black text-slate-800">לפי יום</h3>
              <div className="flex gap-4 text-xs text-slate-500">
                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-amber-400"/>צפיות</span>
                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-slate-800"/>פעולות</span>
              </div>
            </div>
            {!data.days.length ? <p className="text-sm text-slate-400 text-center py-10">אין נתונים לתקופה הזו</p> : (() => {
              const max = Math.max(1, ...data.days.map(views))
              return (
                <div className="flex items-end gap-[2px] h-48" dir="ltr">
                  {data.days.map(d => (
                    <div key={d.date} className="flex-1 h-full flex flex-col justify-end gap-[1px] group relative"
                      title={`${d.date.split('-').reverse().join('.')} · צפיות ${n(views(d))} · פעולות ${n(actions(d))}`}>
                      <div className="bg-amber-400 rounded-t-sm" style={{ height: `${(views(d) / max) * 100}%` }} />
                      <div className="bg-slate-800 rounded-b-sm" style={{ height: `${Math.min(100, (actions(d) / max) * 100)}%`, minHeight: actions(d) ? 2 : 0 }} />
                    </div>
                  ))}
                </div>
              )
            })()}
          </div>
        </>
      )}
    </div>
  )
}
