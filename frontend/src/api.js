import axios from 'axios'
import { loginHref } from './nextPage'

export const API_ROOT = import.meta.env.VITE_API_ROOT ?? 'http://127.0.0.1:8000'

const api = axios.create({ baseURL: `${API_ROOT}/api` })

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('fovi_token')
  if (token) config.headers.Authorization = `Token ${token}`
  return config
})

const wait = (ms) => new Promise((done) => setTimeout(done, ms))

api.interceptors.response.use(undefined, async (err) => {
  const { config, response } = err
  // The login ran out or was ended: forget it, rather than failing on every page
  if (response?.status === 401 && localStorage.getItem('fovi_token') && !config.url.startsWith('/auth/')) {
    localStorage.removeItem('fovi_token')
    window.location.assign(loginHref())
  }
  // Loading something is safe to repeat, so ride out a busy moment
  const busy = !response || [502, 503, 504].includes(response.status)
  if (busy && config?.method === 'get' && (config.tries ?? 0) < 3) {
    config.tries = (config.tries ?? 0) + 1
    await wait(config.tries * 1000 + Math.random() * 1000)
    return api(config)
  }
  throw err
})

export default api

export const mediaUrl = (path) => (!path ? null : path.startsWith('http') ? path : `${API_ROOT}${path}`)

export const CATEGORIES = {
  videographer: { label: 'Videographer' },
  photographer: { label: 'Photographer' },
  drone_pilot: { label: 'Drone pilot' },
}

export const displayName = (u) => (u ? [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username : '')

export const errorText = (err) => {
  const data = err?.response?.data
  if (!data || typeof data === 'string') return 'Something went wrong. Please try again in a moment.'
  if (data.detail) return data.detail
  const flat = (v) => (v && typeof v === 'object' ? Object.values(v).map(flat).filter(Boolean).join(' ') : v)
  if (Array.isArray(data)) return flat(data)
  return Object.entries(data)
    .map(([k, v]) => `${k === 'non_field_errors' ? '' : k.replaceAll('_', ' ') + ': '}${flat(v)}`)
    .join(' · ')
}

export const money = (n) => `₹${Number(n).toLocaleString('en-IN')}`

export const todayIso = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10) }
export const shortDate = (iso) => new Date(`${iso}T00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
export const longDate = (iso) => new Date(`${iso}T00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

export const PHOTO_TYPES = 'image/jpeg,image/png,image/webp'

/** Why a picked file can't be used, or nothing if it's fine. */
export const photoProblem = (file) => {
  if (!PHOTO_TYPES.split(',').includes(file.type)) return 'Use a JPG, PNG or WebP photo.'
  if (file.size > 15 * 1024 * 1024) return 'That photo is over 15 MB. Pick a smaller one.'
}

/** Only real web addresses become links. Anything else, like javascript:, is dropped. */
export const safeUrl = (url) => (/^https?:\/\//i.test(url) ? url : undefined)
