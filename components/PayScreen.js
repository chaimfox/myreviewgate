'use client'
import { useEffect, useState } from 'react'
import { CreditCard, LogOut, RefreshCw } from 'lucide-react'
import Logo from '@/components/Logo'

// New signups wait for payment; overdue keeps access while Polar retries; stores from before billing stay open.
export const needsPayment = (store) => ['pending_payment', 'canceled'].includes(store?.billing_status)

export const perBusiness = (n) => (n >= 3 ? 99 : 130)

// Shown instead of the dashboard until the store has a live Polar subscription.
export default function PayScreen({ store, paid, onRefresh, onLogout }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const n = Math.max(1, store.max_locations || 1)
  const branchManager = store._is_branch_manager

  // Back from Polar: the webhook usually lands within seconds.
  useEffect(() => {
    if (!paid) return
    const t = setInterval(onRefresh, 3000)
    return () => clearInterval(t)
  }, [paid, onRefresh])

  async function pay() {
    setBusy(true); setError('')
    try {
      const res = await fetch('/api/billing/checkout', { method: 'POST' })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      window.location.href = json.url
    } catch (e) {
      setError(e.message || 'משהו השתבש, נסו שוב')
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6" dir="rtl">
      <div className="w-full max-w-sm text-center">
        <div className="flex justify-center mb-6"><Logo size="lg" /></div>
        <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-8 flex flex-col items-center gap-5">
          {paid ? (
            <>
              <RefreshCw size={28} className="animate-spin text-amber-500" />
              <h2 className="text-xl font-black text-slate-900">מאמתים את התשלום…</h2>
              <p className="text-slate-500 text-sm">זה לוקח כמה שניות. הדשבורד ייפתח לבד.</p>
            </>
          ) : branchManager ? (
            <>
              <h2 className="text-xl font-black text-slate-900">המנוי של {store.name} לא פעיל</h2>
              <p className="text-slate-500 text-sm">בעל העסק צריך להסדיר את התשלום כדי שהדשבורד ייפתח.</p>
            </>
          ) : (
            <>
              <div className="w-16 h-16 bg-amber-100 rounded-full flex items-center justify-center">
                <CreditCard size={28} className="text-amber-500" />
              </div>
              <div>
                <h2 className="text-2xl font-black text-slate-900">
                  {store.billing_status === 'canceled' ? 'המנוי הסתיים' : 'עוד צעד אחד'}
                </h2>
                <p className="text-slate-500 text-sm mt-2">
                  {store.billing_status === 'canceled' ? 'חדשו את המנוי כדי לחזור לדשבורד.' : 'מפעילים את המנוי ונכנסים לדשבורד.'}
                </p>
              </div>
              <div className="w-full bg-slate-50 rounded-2xl p-5 border border-slate-100">
                <p className="text-4xl font-black text-slate-900">₪{n * perBusiness(n)}</p>
                <p className="text-slate-400 text-sm mt-1">לחודש · ₪{perBusiness(n)} לעסק · {n} {n === 1 ? 'עסק' : 'עסקים'}</p>
              </div>
              <button onClick={pay} disabled={busy}
                className="w-full bg-amber-500 hover:bg-amber-400 text-white font-black py-4 rounded-2xl transition disabled:opacity-60">
                {busy ? 'פותחים את עמוד התשלום…' : 'לתשלום מאובטח'}
              </button>
              {error && <p className="text-red-500 text-sm">{error}</p>}
              <p className="text-slate-400 text-xs">ביטול בכל עת</p>
            </>
          )}
        </div>
        <button onClick={onLogout} className="mt-6 inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-800">
          <LogOut size={14} /> התנתק
        </button>
      </div>
    </div>
  )
}

export function ManageSubscription() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function open() {
    setBusy(true); setError('')
    try {
      const res = await fetch('/api/billing/portal', { method: 'POST' })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      window.location.href = json.url
    } catch (e) {
      setError(e.message || 'משהו השתבש, נסו שוב')
      setBusy(false)
    }
  }
  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 flex flex-col gap-3">
      <h3 className="font-black text-slate-800">מנוי ותשלום</h3>
      <p className="text-slate-500 text-sm">החלפת כרטיס, חשבוניות וביטול המנוי.</p>
      <button onClick={open} disabled={busy}
        className="self-start bg-slate-900 hover:bg-slate-700 text-white text-sm font-bold px-4 py-2.5 rounded-xl transition disabled:opacity-60">
        {busy ? 'פותחים…' : 'ניהול מנוי'}
      </button>
      {error && <p className="text-red-500 text-sm">{error}</p>}
    </div>
  )
}
