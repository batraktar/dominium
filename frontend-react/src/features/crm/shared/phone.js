// Ukrainian numbers in any form (067…, 380…, +380…) as +380…, the form tel:, Viber, Telegram and WhatsApp understand.
export function intlPhone(phone) {
  let d = String(phone || '').replace(/\D/g, '')
  if (d.length === 10 && d.startsWith('0')) d = `38${d}`
  else if (d.length === 9) d = `380${d}`
  return d ? `+${d}` : ''
}
