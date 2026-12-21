// Quick ways to reach a client from any card: call, Viber, Telegram, WhatsApp and copy the number.
// Ukrainian numbers in any form (067…, 380…, +380…) become +380… first, so every link opens the right chat.
import { useState } from 'react'
import { intlPhone } from './phone.js'

function ContactLinks({ phone, compact = false }) {
  const [copied, setCopied] = useState(false)
  const full = intlPhone(phone)
  if (!full) return null
  const digits = full.slice(1)
  const copy = async () => {
    try { await navigator.clipboard.writeText(full); setCopied(true); window.setTimeout(() => setCopied(false), 1500) } catch { /* no clipboard */ }
  }
  const links = [
    ['ri-phone-line', 'Подзвонити', `tel:${full}`],
    ['ri-chat-1-line', 'Viber', `viber://chat?number=%2B${digits}`],
    ['ri-telegram-line', 'Telegram', `https://t.me/${full}`],
    ['ri-whatsapp-line', 'WhatsApp', `https://wa.me/${digits}`],
  ]
  return (
    <span className={`crm-contact ${compact ? 'is-compact' : ''}`}>
      {links.map(([icon, label, href], i) => (
        <a key={label} className={`crm-contact__a ${i === 0 ? 'is-call' : ''}`} href={href} aria-label={`${label} ${full}`} title={label}
          {...(href.startsWith('http') ? { target: '_blank', rel: 'noreferrer' } : {})}>
          <i className={icon} aria-hidden="true" />{compact && i > 0 ? null : <span>{i === 0 ? full : label}</span>}
        </a>
      ))}
      <button type="button" className="crm-contact__a" onClick={copy} aria-label="Скопіювати номер" title="Скопіювати номер">
        <i className={copied ? 'ri-check-line' : 'ri-file-copy-line'} aria-hidden="true" />{compact ? null : <span>{copied ? 'Скопійовано' : 'Копіювати'}</span>}
      </button>
    </span>
  )
}

export default ContactLinks
