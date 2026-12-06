// Public market payload of the site (/site-data/market.json) and a flat map projection for it.
import apiClient from '../../../shared/api/client.js'
import { apiEndpoints } from '../../../shared/api/endpoints.js'

let cached = null

export async function loadSiteMarket({ fresh = false } = {}) {
  if (!cached || fresh) {
    cached = apiClient.get(apiEndpoints.siteMarket, { query: fresh ? { t: Date.now() } : undefined })
      .then((response) => response.data)
      .catch((error) => { cached = null; throw error })
  }
  return cached
}

const pct = (values, p) => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(p * sorted.length)))]
}

// Frame from the 2nd to the 98th percentile, so a few far-off points do not shrink the map.
export function frameOf(points) {
  const lats = points.map((p) => p[0])
  const lngs = points.map((p) => p[1])
  const pad = 0.04
  return { la0: pct(lats, 0.02) - pad, la1: pct(lats, 0.98) + pad, lo0: pct(lngs, 0.02) - pad, lo1: pct(lngs, 0.98) + pad }
}

// Frame around the busiest settlements (where the bubbles are), with some land around them.
export function frameOfCities(cities, pad = 0.14) {
  const lats = cities.map((c) => c.lat)
  const lngs = cities.map((c) => c.lng)
  return { la0: Math.min(...lats) - pad, la1: Math.max(...lats) + pad, lo0: Math.min(...lngs) - pad * 1.4, lo1: Math.max(...lngs) + pad * 1.4 }
}

// Keep a label only where it does not overlap one already placed (bubbles first, then labels).
export function freeLabels(items, charW = 6.2, h = 12) {
  const taken = items.map(({ x, y, r }) => [x - r, y - r, 2 * r, 2 * r])
  return items.filter(({ c, x, y, r }) => {
    const w = c.name.length * charW
    const box = [x - w / 2, y + r + 2, w, h]
    const hit = taken.some((t) => box[0] < t[0] + t[2] && box[0] + box[2] > t[0] && box[1] < t[1] + t[3] && box[1] + box[3] > t[1])
    if (!hit) taken.push(box)
    return !hit
  })
}

export function inFrame(frame, lat, lng) {
  return lat >= frame.la0 && lat <= frame.la1 && lng >= frame.lo0 && lng <= frame.lo1
}

export function projector(frame, width, height, padding) {
  // degrees of longitude are shorter than degrees of latitude at 48°N
  const kx = Math.cos((48.4 * Math.PI) / 180)
  const spanX = (frame.lo1 - frame.lo0) * kx
  const spanY = frame.la1 - frame.la0
  const scale = Math.min((width - 2 * padding) / spanX, (height - 2 * padding) / spanY)
  const offX = (width - spanX * scale) / 2
  const offY = (height - spanY * scale) / 2
  return (lat, lng) => [offX + (lng - frame.lo0) * kx * scale, offY + (frame.la1 - lat) * scale]
}

// low → red, high → green (the brand rule for value bars)
export function rampColor(t) {
  const k = Math.min(1, Math.max(0, t))
  const hue = 4 + k * 128
  return `hsl(${hue.toFixed(0)} 58% ${(46 - k * 8).toFixed(0)}%)`
}
