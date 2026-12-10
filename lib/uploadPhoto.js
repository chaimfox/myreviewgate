// Uploads a photo for Google to fetch → its public URL.
export async function uploadPhoto(file, locationId) {
  const form = new FormData()
  form.append('file', file)
  if (locationId) form.append('locationId', locationId)
  const res = await fetch('/api/google/media', { method: 'POST', body: form })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json.error || 'העלאת התמונה נכשלה')
  return json.url
}
