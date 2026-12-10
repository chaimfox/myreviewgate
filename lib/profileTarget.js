import { svc } from '@/lib/google'
import { storeAccess, isActive } from '@/lib/access'

// Which Google location the signed-in user may manage: the single business's location, a chain owner's branch,
// or a branch manager's own branch → { tokenRow, path, locationId, access } or { error, status }.
export async function profileTarget(supabase, userId, locationId) {
  const access = await storeAccess(supabase, userId)
  if (!access) return { error: 'Unauthorized', status: 401 }
  if (!isActive(access)) return { error: 'החשבון אינו פעיל', status: 403 }

  const db = svc()
  const [{ data: tokenRow }, { data: store }] = await Promise.all([
    db.from('google_oauth_tokens').select('*').eq('store_id', access.storeId).maybeSingle(),
    db.from('stores').select('type, name').eq('id', access.storeId).single(),
  ])
  if (!tokenRow) return { error: 'חשבון Google לא מחובר', status: 400 }

  const wanted = access.locationId ?? locationId ?? null
  if (!wanted) {
    if (store?.type === 'chain') return { error: 'בחרו סניף', status: 400 }
    if (!tokenRow.google_location_name) return { error: 'העסק לא מקושר למיקום ב-Google', status: 400 }
    return { tokenRow, path: tokenRow.google_location_name, locationId: null, access, storeName: store?.name }
  }
  const { data: loc } = await db.from('locations').select('id, store_id, name, google_location_name').eq('id', wanted).maybeSingle()
  if (!loc || loc.store_id !== access.storeId) return { error: 'Not found', status: 404 }
  if (!loc.google_location_name) return { error: 'הסניף לא מקושר למיקום ב-Google', status: 400 }
  return { tokenRow, path: loc.google_location_name, locationId: loc.id, access, storeName: store?.name, branchName: loc.name }
}

export const googleError = (e) => e.reconnect ? 'צריך לחבר את Google מחדש'
  : e.apiDisabled ? 'השירות הזה עוד לא הופעל בחשבון Google Cloud של האתר' : e.message

// Resolves the target for a route handler from the request's locationId.
export async function routeTarget(locationId) {
  const { createRouteHandlerClient } = await import('@supabase/auth-helpers-nextjs')
  const { cookies } = await import('next/headers')
  const supabase = createRouteHandlerClient({ cookies })
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Unauthorized', status: 401 }
  return profileTarget(supabase, user.id, locationId)
}
