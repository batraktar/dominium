// Links with UTM labels for every place where the agency is listed, so «Джерела трафіку» shows each one apart.
import { useState } from 'react'

const SITE = 'https://dominium.com.ua'
const PLACES = [
  { id: 'domria', medium: 'profile', name: 'DOM.RIA', where: 'Налаштування моєї компанії → посилання на сайт' },
  { id: 'olx', medium: 'profile', name: 'OLX', where: 'Профіль або бізнес-сторінка, якщо OLX дозволяє посилання' },
  { id: 'google_business', medium: 'profile', name: 'Google Карти', where: 'Профіль компанії → Сайт' },
  { id: 'telegram', medium: 'social', name: 'Telegram-канал', where: 'Пост з об’єктом або опис каналу', page: '/search/' },
  { id: 'instagram', medium: 'social', name: 'Instagram', where: 'Посилання в шапці профілю' },
  { id: 'facebook', medium: 'social', name: 'Facebook', where: 'Сторінка, пости, групи «Нерухомість Закарпаття»', page: '/search/' },
  { id: 'tiktok', medium: 'social', name: 'TikTok', where: 'Посилання в профілі' },
]
const TR = { а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y', і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ь: '', ю: 'iu', я: 'ia', ё: 'e', ы: 'y', э: 'e', ъ: '' }

const slug = (v) => [...String(v).trim().toLowerCase()].map((c) => TR[c] ?? c).join('')
  .replace(/['’ʼ]/g, '').replace(/\s+/g, '_').replace(/[^a-z0-9_-]/g, '').replace(/_+/g, '_').replace(/^_|_$/g, '')

function utmLink(place, page, campaign) {
  const url = new URL(page || place.page || '/', SITE)
  url.searchParams.set('utm_source', place.id)
  url.searchParams.set('utm_medium', place.medium)
  const camp = slug(campaign || '')
  if (camp) url.searchParams.set('utm_campaign', camp)
  return url.toString()
}

async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true } catch { /* fallback below */ }
  const ta = Object.assign(document.createElement('textarea'), { value: text })
  ta.setAttribute('readonly', '')
  ta.style.cssText = 'position:fixed;opacity:0'
  document.body.append(ta)
  ta.select()
  const ok = document.execCommand('copy')
  ta.remove()
  return ok
}

function UtmBuilder({ objects = [] }) {
  const [page, setPage] = useState('')
  const [campaign, setCampaign] = useState('')
  const [copied, setCopied] = useState('')
  const onCopy = async (id, link) => setCopied((await copy(link)) ? id : `fail:${id}`)

  return (
    <div className="journey-card utm-card">
      <h3>Посилання з мітками</h3>
      <p className="settings-muted">Вставте посилання там, де розміщуєте агенцію, і в «Джерела трафіку» буде видно кожен майданчик окремо.</p>
      <div className="utm-fields">
        <label>Сторінка
          <select className="admin-input" value={page} onChange={(e) => setPage(e.target.value)}>
            <option value="">Як радимо для майданчика</option>
            <option value="/">Головна</option>
            <option value="/search/">Пошук</option>
            {objects.filter((o) => o.property__slug).slice(0, 20).map((o) => (
              <option key={o.property__slug} value={`/property/${o.property__slug}/`}>{String(o.property__title || o.property__slug).slice(0, 50)}</option>
            ))}
          </select>
        </label>
        <label>Кампанія (не обов’язково)
          <input className="admin-input" value={campaign} maxLength={40} placeholder="напр. Ужгород будинки" onChange={(e) => setCampaign(e.target.value)} />
        </label>
      </div>
      {PLACES.map((p) => {
        const link = utmLink(p, page, campaign)
        const state = copied === p.id ? 'Скопійовано' : copied === `fail:${p.id}` ? 'Виділіть вручну' : 'Копіювати'
        return (
          <div className="utm-row" key={p.id}>
            <div><b>{p.name}</b><small>{p.where}</small><code>{link}</code></div>
            <button type="button" className="utm-copy" onClick={() => onCopy(p.id, link)}>{state}</button>
          </div>
        )
      })}
    </div>
  )
}

export default UtmBuilder
