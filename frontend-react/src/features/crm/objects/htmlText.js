// The site stores descriptions as HTML paragraphs; the CRM shows and edits them as plain text.
export function htmlToText(html) {
  if (!html) return ''
  const marked = String(html).replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h\d)>/gi, '\n\n').replace(/<li[^>]*>/gi, '• ')
  const doc = new DOMParser().parseFromString(marked, 'text/html')
  return (doc.body.textContent || '').replace(/\n{3,}/g, '\n\n').trim()
}

const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export function textToHtml(text) {
  return String(text || '').trim().split(/\n\s*\n+/).map((p) => p.split('\n').map((l) => escape(l.trim())).filter(Boolean).join('<br>'))
    .filter(Boolean).map((p) => `<p>${p}</p>`).join('')
}
