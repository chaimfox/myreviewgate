'use client'

import { useState } from 'react'
import GoogleProfile from '@/components/GoogleProfile'
import GooglePosts from '@/components/GooglePosts'
import GooglePhotos from '@/components/GooglePhotos'
import GoogleInsights from '@/components/GoogleInsights'

const TABS = [['details', 'פרטי העסק'], ['posts', 'פוסטים'], ['photos', 'תמונות'], ['insights', 'ביצועים']]

// The "Google profile" tab: one business, or a branch of a chain, managed on Google Business Profile.
export default function GoogleBusiness({ store, locations, isBranchManager }) {
  const isChain = store?.type === 'chain' && !isBranchManager
  const linked = (locations ?? []).filter(l => l.google_location_name)
  const [tab, setTab] = useState('details')
  const [locationId, setLocationId] = useState(isBranchManager ? locations?.[0]?.id ?? null : isChain ? linked[0]?.id ?? null : null)

  // "All branches" exists only for comparing performance; every other view needs one location.
  const one = locationId || (isChain ? linked[0]?.id : locationId) || null

  if (isChain && !linked.length) return (
    <div className="bg-white rounded-2xl p-8 text-center text-slate-500 text-sm border border-slate-100" dir="rtl">
      אף סניף עוד לא מקושר למיקום ב-Google. קשרו סניפים בלשונית &quot;סניפים&quot;.
    </div>
  )

  return (
    <div className="flex flex-col gap-4" dir="rtl">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex bg-white border border-slate-100 rounded-xl p-1 shadow-sm">
          {TABS.map(([id, label]) => (
            <button key={id} onClick={() => setTab(id)}
              className={`px-4 py-2 rounded-lg text-sm font-bold transition ${tab === id ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-800'}`}>
              {label}
            </button>
          ))}
        </div>
        {isChain && !(tab === 'posts') && (
          <select value={tab === 'insights' ? (locationId ?? '') : one ?? ''} onChange={e => setLocationId(e.target.value)}
            className="border border-slate-200 bg-white rounded-xl px-3 py-2.5 text-sm font-semibold focus:outline-none focus:border-amber-400">
            {tab === 'insights' && <option value="">כל הסניפים (השוואה)</option>}
            {linked.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
        )}
      </div>

      {tab === 'details' && <GoogleProfile key={one ?? 'one'} locationId={one} />}
      {tab === 'posts' && <GooglePosts isChain={isChain} linked={linked} locationId={one} />}
      {tab === 'photos' && <GooglePhotos key={one ?? 'one'} locationId={one} />}
      {tab === 'insights' && <GoogleInsights key={locationId || 'all'} locationId={locationId || null} isChain={isChain} />}
    </div>
  )
}
