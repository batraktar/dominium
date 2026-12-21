// Calls for one object's CRM card (work fields, people, notes, feed) and for the people table.
import apiClient from '../../../shared/api/client.js'

const base = '/api/admin/crm'
const send = async (url, method, json) => (await apiClient.request(url, { method, json, csrf: true })).data

export const loadCard = async (id) => (await apiClient.get(`${base}/objects/${id}/card/`)).data
export const saveWork = (id, patch) => send(`${base}/objects/${id}/card/`, 'PATCH', patch)
export const addPerson = (id, body) => send(`${base}/objects/${id}/people/`, 'POST', body)
export const removePerson = (id, linkId) => send(`${base}/objects/${id}/people/${linkId}/`, 'DELETE')
export const addNote = (id, text) => send(`${base}/objects/${id}/notes/`, 'POST', { text })

export const findPeople = async (q = '', role = '') =>
  (await apiClient.get(`${base}/people/?q=${encodeURIComponent(q)}&role=${role}`)).data?.results || []
export const findPeoplePage = async (q = '', role = '', limit = 60) =>
  (await apiClient.get(`${base}/people/?q=${encodeURIComponent(q)}&role=${role}&limit=${limit}`)).data || { results: [], total: 0 }
export const loadPerson = async (pid) => (await apiClient.get(`${base}/people/${pid}/`)).data
export const createPerson = (body) => send(`${base}/people/`, 'POST', body)
export const savePerson = (pid, body) => send(`${base}/people/${pid}/`, 'PATCH', body)
