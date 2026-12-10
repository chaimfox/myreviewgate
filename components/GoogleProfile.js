'use client'

import { useCallback, useEffect, useState } from 'react'
import { RefreshCw, ExternalLink, Sparkles, X, Plus, Clock } from 'lucide-react'

// Sunday first, as the week runs in Israel.
const DAYS = [
  ['SUNDAY', 'ראשון'], ['MONDAY', 'שני'], ['TUESDAY', 'שלישי'], ['WEDNESDAY', 'רביעי'],
  ['THURSDAY', 'חמישי'], ['FRIDAY', 'שישי'], ['SATURDAY', 'שבת'],
]

const weekFrom = (hours) => Object.fromEntries(DAYS.map(([d]) => [d, hours.filter(h => h.day === d).map(h => ({ open: h.open, close: h.close }))]))
const hoursFrom = (week) => DAYS.flatMap(([d]) => week[d].map(r => ({ day: d, open: r.open, close: r.close })))
const SHORT = { open: '08:00', close: '14:00' }
const holidayDates = (form) => new Set((form.holidays ?? []).map(h => h.date))
const fmtDate = d => { const [y, m, day] = d.split('-'); return `${Number(day)}.${Number(m)}.${y}` }
const weekday = d => new Date(`${d}T12:00:00`).toLocaleDateString('he-IL', { weekday: 'long' })

// Israeli holidays from the Hebrew calendar: closed, a short day, or regular hours, one tap each.
function HolidayHours({ holidays, special, onChange }) {
  const at = d => special.find(s => s.date === d)
  const put = (date, entry) => onChange([...special.filter(s => s.date !== date), ...(entry ? [{ date, ...entry }] : [])])
  const missing = holidays.filter(h => h.suggest !== 'regular' && !at(h.date))
  const t = 'border border-slate-200 rounded-lg px-1.5 py-1 text-xs focus:outline-none focus:border-amber-400'
  return (
    <div className="border border-amber-100 bg-amber-50/40 rounded-xl p-3 flex flex-col gap-1">
      <div className="flex items-center justify-between mb-1">
        <p className="text-sm font-bold text-slate-700">חגים קרובים 🇮🇱</p>
        {missing.length > 0 && (
          <button onClick={() => onChange([...special, ...missing.map(h => ({ date: h.date, ...(h.suggest === 'closed' ? { closed: true } : SHORT) }))])}
            className="text-xs font-bold text-white bg-amber-500 hover:bg-amber-400 rounded-lg px-3 py-1.5">
            החל המלצה על {missing.length} ימים
          </button>
        )}
      </div>
      {holidays.map(h => {
        const cur = at(h.date)
        const mode = !cur ? 'regular' : cur.closed ? 'closed' : 'short'
        return (
          <div key={h.date} className="flex flex-wrap items-center gap-2 py-1.5 border-b border-amber-100/70 last:border-0">
            <div className="w-44">
              <p className="text-sm font-semibold text-slate-800">{h.name}</p>
              <p className="text-[11px] text-slate-400">{weekday(h.date)} · {fmtDate(h.date)}</p>
            </div>
            <div className="flex bg-white border border-slate-200 rounded-lg p-0.5 text-xs">
              {[['closed', 'סגור'], ['short', 'מקוצר'], ['regular', 'רגיל']].map(([m, label]) => (
                <button key={m} onClick={() => put(h.date, m === 'closed' ? { closed: true } : m === 'short' ? (cur && !cur.closed ? { open: cur.open, close: cur.close } : SHORT) : null)}
                  className={`px-2.5 py-1 rounded-md font-bold ${mode === m ? 'bg-slate-900 text-white' : 'text-slate-500'}`}>
                  {label}
                </button>
              ))}
            </div>
            {mode === 'short' && (
              <span className="flex items-center gap-1" dir="ltr">
                <input type="time" value={cur.open} className={t} onChange={e => put(h.date, { open: e.target.value, close: cur.close })} />–
                <input type="time" value={cur.close} className={t} onChange={e => put(h.date, { open: cur.open, close: e.target.value })} />
              </span>
            )}
            {mode === 'regular' && h.suggest !== 'regular' && (
              <span className="text-[11px] text-amber-700">מומלץ: {h.suggest === 'closed' ? 'סגור' : 'מקוצר'}</span>
            )}
          </div>
        )
      })}
    </div>
  )
}

const allDay = (r) => r.open === '00:00' && (r.close === '24:00' || r.close === '00:00')

function Section({ title, hint, children }) {
  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 flex flex-col gap-4">
      <div>
        <h3 className="font-black text-slate-800">{title}</h3>
        {hint && <p className="text-xs text-slate-400 mt-1">{hint}</p>}
      </div>
      {children}
    </div>
  )
}

// The location's details as Google shows them now, edited and saved back to Google.
export default function GoogleProfile({ locationId }) {
  const [saved, setSaved]     = useState(null)   // as loaded from Google
  const [form, setForm]       = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError]     = useState('')
  const [saving, setSaving]   = useState(false)
  const [notice, setNotice]   = useState('')
  const [catQuery, setCatQuery] = useState('')
  const [catResults, setCatResults] = useState([])
  const [aiNotes, setAiNotes] = useState('')
  const [aiBusy, setAiBusy]   = useState(false)

  const qs = locationId ? `?locationId=${locationId}` : ''

  const load = useCallback(async () => {
    setLoading(true); setError(''); setNotice('')
    try {
      const res = await fetch(`/api/google/profile${qs}`, { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      const f = { ...json, week: weekFrom(json.hours) }
      setSaved(f); setForm(structuredClone(f))
    } catch (e) {
      setError(e.message || 'לא הצלחנו לטעון את הפרופיל מ-Google')
      setSaved(null); setForm(null)
    } finally {
      setLoading(false)
    }
  }, [qs])

  useEffect(() => { load() }, [load])

  // Category search, debounced.
  useEffect(() => {
    if (catQuery.trim().length < 2) { setCatResults([]); return }
    const t = setTimeout(async () => {
      const res = await fetch(`/api/google/profile/categories?q=${encodeURIComponent(catQuery.trim())}${locationId ? `&locationId=${locationId}` : ''}`)
      const json = await res.json().catch(() => ({}))
      setCatResults(json.categories ?? [])
    }, 350)
    return () => clearTimeout(t)
  }, [catQuery, locationId])

  const set = (patch) => setForm(f => ({ ...f, ...patch }))
  const setDay = (day, ranges) => setForm(f => ({ ...f, week: { ...f.week, [day]: ranges } }))

  // Only what changed goes to Google.
  function changes() {
    if (!form || !saved) return {}
    const out = {}
    const h = hoursFrom(form.week)
    if (JSON.stringify(h) !== JSON.stringify(hoursFrom(saved.week))) out.hours = h
    const byDate = l => JSON.stringify([...l].filter(x => x.date).sort((a, b) => a.date.localeCompare(b.date)))
    if (byDate(form.specialHours) !== byDate(saved.specialHours)) out.specialHours = form.specialHours.filter(s => s.date)
    if (form.phone.trim() !== saved.phone) out.phone = form.phone.trim()
    if (form.website.trim() !== saved.website) out.website = form.website.trim()
    if (form.description.trim() !== saved.description.trim()) out.description = form.description.trim()
    const cats = c => ({ primary: c.primary?.name, additional: c.additional.map(a => a.name) })
    if (JSON.stringify(cats(form.categories)) !== JSON.stringify(cats(saved.categories))) out.categories = cats(form.categories)
    return out
  }
  const dirty = Object.keys(changes())

  async function save() {
    const body = changes()
    if (!Object.keys(body).length) return
    setSaving(true); setError(''); setNotice('')
    try {
      const res = await fetch('/api/google/profile', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, locationId }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      await load()
      setNotice('נשמר ב-Google. חלק מהשינויים עוברים בדיקה של Google לפני שהם מופיעים.')
    } catch (e) {
      setError(e.message || 'השמירה נכשלה')
    } finally {
      setSaving(false)
    }
  }

  async function writeDescription() {
    setAiBusy(true); setError('')
    try {
      const res = await fetch('/api/google/profile/describe', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locationId, notes: aiNotes, current: form.description,
          categories: [form.categories.primary, ...form.categories.additional].filter(Boolean).map(c => c.displayName).join(', '),
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      set({ description: json.description })
    } catch (e) {
      setError(e.message || 'ה-AI לא זמין כרגע')
    } finally {
      setAiBusy(false)
    }
  }

  const input = 'w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-amber-400'
  const time = 'border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:border-amber-400'

  return (
    <div className="max-w-2xl flex flex-col gap-4 pb-24" dir="rtl">
      {loading && <div className="flex justify-center py-16"><RefreshCw size={22} className="animate-spin text-amber-500" /></div>}
      {!loading && error && !form && (
        <div className="bg-red-50 border border-red-100 text-red-600 rounded-2xl p-5 text-sm flex items-center justify-between gap-3">
          {error}
          <button onClick={load} className="text-red-700 font-bold underline">נסו שוב</button>
        </div>
      )}

      {!loading && form && (
        <>
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-slate-400">כך העסק מופיע ב-Google</p>
              <p className="font-black text-slate-900 text-lg">{form.title}</p>
              {form.pendingEdits && (
                <span className="inline-flex items-center gap-1 mt-1 text-xs font-bold text-amber-700 bg-amber-50 border border-amber-100 rounded-full px-2.5 py-0.5">
                  <Clock size={11}/> יש שינויים שממתינים לאישור Google
                </span>
              )}
            </div>
            {form.mapsUri && (
              <a href={form.mapsUri} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-sm font-bold text-amber-600 hover:text-amber-700">
                צפייה בגוגל <ExternalLink size={14}/>
              </a>
            )}
          </div>

          <Section title="שעות פתיחה">
            <div className="flex flex-col gap-2">
              {DAYS.map(([d, label]) => {
                const ranges = form.week[d]
                const is24 = ranges.length === 1 && allDay(ranges[0])
                return (
                  <div key={d} className="flex items-start gap-3 py-1.5 border-b border-slate-50 last:border-0">
                    <label className="flex items-center gap-2 w-24 pt-1.5 text-sm font-semibold text-slate-700">
                      <input type="checkbox" checked={ranges.length > 0}
                        onChange={e => setDay(d, e.target.checked ? [{ open: '09:00', close: '18:00' }] : [])} />
                      {label}
                    </label>
                    {!ranges.length ? <span className="text-sm text-slate-400 pt-1.5">סגור</span> : (
                      <div className="flex flex-col gap-1.5 flex-1">
                        {!is24 && ranges.map((r, i) => (
                          <div key={i} className="flex items-center gap-2" dir="ltr">
                            <input type="time" value={r.open} className={time}
                              onChange={e => setDay(d, ranges.map((x, j) => j === i ? { ...x, open: e.target.value } : x))} />
                            <span className="text-slate-400">–</span>
                            <input type="time" value={r.close === '24:00' ? '00:00' : r.close} className={time}
                              onChange={e => setDay(d, ranges.map((x, j) => j === i ? { ...x, close: e.target.value } : x))} />
                            {ranges.length > 1 && (
                              <button onClick={() => setDay(d, ranges.filter((_, j) => j !== i))} className="text-slate-400 hover:text-red-500"><X size={15}/></button>
                            )}
                          </div>
                        ))}
                        <div className="flex items-center gap-4 text-xs">
                          {!is24 && ranges.length < 3 && (
                            <button onClick={() => setDay(d, [...ranges, { open: '17:00', close: '22:00' }])} className="text-amber-600 font-bold">+ טווח שעות</button>
                          )}
                          <label className="flex items-center gap-1.5 text-slate-500">
                            <input type="checkbox" checked={is24}
                              onChange={e => setDay(d, e.target.checked ? [{ open: '00:00', close: '24:00' }] : [{ open: '09:00', close: '18:00' }])} />
                            24 שעות
                          </label>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </Section>

          <Section title="שעות מיוחדות" hint="חגים, ימי סגירה ושעות שונות בתאריך מסוים. רק תאריכים עתידיים מוצגים.">
            {form.holidays?.length > 0 && (
              <HolidayHours holidays={form.holidays} special={form.specialHours} onChange={list => set({ specialHours: list })} />
            )}
            {form.specialHours.length > 0 && <p className="text-xs font-bold text-slate-500 mt-1">תאריכים נוספים</p>}
            {form.specialHours.map((s, i) => holidayDates(form).has(s.date) ? null : (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <input type="date" value={s.date} className={time}
                  onChange={e => set({ specialHours: form.specialHours.map((x, j) => j === i ? { ...x, date: e.target.value } : x) })} />
                <label className="flex items-center gap-1.5 text-sm text-slate-600">
                  <input type="checkbox" checked={!!s.closed}
                    onChange={e => set({ specialHours: form.specialHours.map((x, j) => j === i
                      ? (e.target.checked ? { date: x.date, closed: true } : { date: x.date, open: '09:00', close: '14:00' }) : x) })} />
                  סגור
                </label>
                {!s.closed && (
                  <span className="flex items-center gap-2" dir="ltr">
                    <input type="time" value={s.open} className={time}
                      onChange={e => set({ specialHours: form.specialHours.map((x, j) => j === i ? { ...x, open: e.target.value } : x) })} />
                    –
                    <input type="time" value={s.close} className={time}
                      onChange={e => set({ specialHours: form.specialHours.map((x, j) => j === i ? { ...x, close: e.target.value } : x) })} />
                  </span>
                )}
                <button onClick={() => set({ specialHours: form.specialHours.filter((_, j) => j !== i) })} className="text-slate-400 hover:text-red-500"><X size={15}/></button>
              </div>
            ))}
            <button onClick={() => set({ specialHours: [...form.specialHours, { date: '', closed: true }] })}
              className="self-start flex items-center gap-1 text-sm font-bold text-amber-600"><Plus size={14}/> הוספת תאריך</button>
          </Section>

          <Section title="פרטי קשר">
            <label className="text-sm font-semibold text-slate-600">טלפון
              <input value={form.phone} onChange={e => set({ phone: e.target.value })} className={`${input} mt-1`} dir="ltr" placeholder="03-1234567" />
            </label>
            <label className="text-sm font-semibold text-slate-600">אתר
              <input value={form.website} onChange={e => set({ website: e.target.value })} className={`${input} mt-1`} dir="ltr" placeholder="https://" />
            </label>
          </Section>

          <Section title="תיאור העסק" hint="מופיע בפרופיל תחת ״מהעסק״. עד 750 תווים, בלי קישורים.">
            <textarea value={form.description} onChange={e => set({ description: e.target.value })} rows={6} maxLength={750} className={input} />
            <p className="text-xs text-slate-400 -mt-2 text-left" dir="ltr">{form.description.length}/750</p>
            <div className="bg-amber-50/60 border border-amber-100 rounded-xl p-3 flex flex-col gap-2">
              <p className="text-xs font-bold text-amber-700 flex items-center gap-1"><Sparkles size={12}/> ניסוח עם AI</p>
              <input value={aiNotes} onChange={e => setAiNotes(e.target.value)} className={input}
                placeholder="מה חשוב להגיד? למשל: מסעדה איטלקית משפחתית, פסטה טרייה, מתאים לילדים" />
              <button onClick={writeDescription} disabled={aiBusy}
                className="self-start bg-amber-500 hover:bg-amber-400 text-white text-sm font-bold px-4 py-2 rounded-xl transition disabled:opacity-60">
                {aiBusy ? 'מנסח…' : form.description ? 'שפר את התיאור' : 'נסח תיאור'}
              </button>
            </div>
          </Section>

          <Section title="קטגוריות" hint="הקטגוריה הראשית קובעת באילו חיפושים העסק מופיע. שינוי שלה עובר בדיקה של Google.">
            <div className="flex flex-wrap gap-2">
              {form.categories.primary && (
                <span className="bg-amber-500 text-white text-sm font-bold rounded-full px-3 py-1">{form.categories.primary.displayName} · ראשית</span>
              )}
              {form.categories.additional.map(c => (
                <span key={c.name} className="bg-slate-100 text-slate-700 text-sm rounded-full pl-2 pr-3 py-1 flex items-center gap-1.5">
                  {c.displayName}
                  <button title="הפוך לראשית" onClick={() => set({ categories: {
                    primary: c, additional: [form.categories.primary, ...form.categories.additional.filter(a => a.name !== c.name)].filter(Boolean),
                  } })} className="text-[11px] text-amber-600 font-bold">ראשית</button>
                  <button onClick={() => set({ categories: { ...form.categories, additional: form.categories.additional.filter(a => a.name !== c.name) } })}
                    className="text-slate-400 hover:text-red-500"><X size={13}/></button>
                </span>
              ))}
            </div>
            <div className="relative">
              <input value={catQuery} onChange={e => setCatQuery(e.target.value)} className={input} placeholder="חיפוש קטגוריה להוספה, למשל: בית קפה" />
              {catResults.length > 0 && (
                <div className="absolute z-10 top-full mt-1 inset-x-0 bg-white border border-slate-200 rounded-xl shadow-lg max-h-60 overflow-y-auto">
                  {catResults.map(c => {
                    const has = c.name === form.categories.primary?.name || form.categories.additional.some(a => a.name === c.name)
                    return (
                      <button key={c.name} disabled={has || form.categories.additional.length >= 9}
                        onClick={() => { set({ categories: form.categories.primary
                          ? { ...form.categories, additional: [...form.categories.additional, c] }
                          : { ...form.categories, primary: c } }); setCatQuery('') }}
                        className="w-full text-right px-4 py-2 text-sm hover:bg-amber-50 disabled:opacity-40">
                        {c.displayName}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </Section>

          <div className="fixed bottom-16 md:bottom-6 inset-x-4 md:inset-x-auto md:left-8 md:w-[28rem] z-20">
            {(error || notice) && (
              <p className={`mb-2 text-sm rounded-xl px-4 py-2.5 shadow-sm ${error ? 'bg-red-50 text-red-600 border border-red-100' : 'bg-emerald-50 text-emerald-700 border border-emerald-100'}`}>
                {error || notice}
              </p>
            )}
            {dirty.length > 0 && (
              <div className="bg-slate-900 text-white rounded-2xl shadow-xl p-3 flex items-center justify-between gap-3">
                <span className="text-sm pr-2">{dirty.length} {dirty.length === 1 ? 'שינוי' : 'שינויים'} שלא נשמרו</span>
                <div className="flex gap-2">
                  <button onClick={() => setForm(structuredClone(saved))} className="text-sm text-slate-300 px-3 py-2">ביטול</button>
                  <button onClick={save} disabled={saving}
                    className="bg-amber-500 hover:bg-amber-400 text-white text-sm font-bold px-4 py-2 rounded-xl transition disabled:opacity-60">
                    {saving ? 'שומר ב-Google…' : 'שמירה ב-Google'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}

