import { svc } from '@/lib/google'

// The store the signed-in user may act on: the owner gets the whole store, a branch manager only their branch.
export async function storeAccess(supabase, userId) {
  const { data: store } = await supabase.from('stores').select('id, name, status, billing_status').eq('user_id', userId).maybeSingle()
  if (store) return { storeId: store.id, storeName: store.name, status: store.status, billing: store.billing_status, locationId: null }

  const { data: profile } = await supabase.from('profiles').select('role, location_id').eq('id', userId).maybeSingle()
  if (profile?.role !== 'branch_manager' || !profile.location_id) return null

  const { data: loc } = await svc().from('locations').select('store_id, stores(name, status, billing_status)').eq('id', profile.location_id).maybeSingle()
  return loc ? { storeId: loc.store_id, storeName: loc.stores?.name ?? '', status: loc.stores?.status, billing: loc.stores?.billing_status, locationId: profile.location_id } : null
}

// A review is in reach when it's the user's store and, for a branch manager, their branch.
export function canAct(access, row) {
  return !!row && row.store_id === access.storeId && (!access.locationId || row.location_id === access.locationId)
}

// Paid actions (AI drafts, publishing to Google) only for an active store with a live subscription.
export const isActive = (access) => access?.status === 'approved' && !['pending_payment', 'canceled'].includes(access?.billing)
