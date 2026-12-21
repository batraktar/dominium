// Calls of the CRM «Об'єкти» section; the object and photo endpoints are the site's own staff API.
import apiClient from '../../../shared/api/client.js'
import { apiEndpoints } from '../../../shared/api/endpoints.js'

export const loadObjects = async () => (await apiClient.get(apiEndpoints.crmObjects)).data?.results || []
export const loadObject = async (id) => (await apiClient.get(apiEndpoints.propertyItem(id))).data
export const loadTypes = async () => {
  const [t, d] = await Promise.all([apiClient.get(apiEndpoints.propertyTypes), apiClient.get(apiEndpoints.dealTypes)])
  const list = (r) => r.data?.results || r.data || []
  return { types: list(t), deals: list(d) }
}

export const createObject = async (payload) => (await apiClient.postJson(apiEndpoints.properties, payload)).data
export const saveObject = async (id, payload) =>
  (await apiClient.request(apiEndpoints.propertyItem(id), { method: 'PATCH', json: payload, csrf: true })).data

export const loadPhotos = async (id) => (await apiClient.get(apiEndpoints.propertyImages(id))).data?.results || []
export async function uploadPhotos(id, files) {
  const form = new FormData()
  files.forEach((f) => form.append('images', f))
  const r = await apiClient.request(apiEndpoints.propertyImages(id), { method: 'POST', body: form, csrf: true, timeoutMs: 120000 })
  return r.data?.errors || []
}
export const reorderPhotos = (id, order) =>
  apiClient.request(apiEndpoints.propertyImagesReorder(id), { method: 'POST', json: { order }, csrf: true })
export const deletePhoto = (imageId) => apiClient.request(apiEndpoints.propertyImageDetail(imageId), { method: 'DELETE', csrf: true })
export const makeMain = (imageId) =>
  apiClient.request(apiEndpoints.propertyImageDetail(imageId), { method: 'PATCH', json: { is_main: true }, csrf: true })

// street address for a point put on the map (OpenStreetMap, no key)
export async function addressAt(lat, lng) {
  try {
    const r = await (await fetch(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}&limit=1`)).json()
    const p = r.features?.[0]?.properties || {}
    return [p.city || p.town || p.village || p.county, [p.street, p.housenumber].filter(Boolean).join(' ')].filter(Boolean).join(', ')
  } catch { return '' }
}
