// Money and dates for the deals board, Ukrainian style.
const SIGN = { USD: '$', UAH: 'грн', EUR: '€' }
const NUMBER = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 0 })
export const DATE = new Intl.DateTimeFormat('uk-UA', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export function money(value, currency) {
  if (value == null || value === '') return '—'
  const sign = SIGN[currency] || currency
  return currency === 'UAH' ? `${NUMBER.format(value)} ${sign}` : `${sign}${NUMBER.format(value)}`
}

const pad = (n) => String(n).padStart(2, '0')
export function toLocalInput(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
