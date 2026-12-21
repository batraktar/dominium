// CRM «Об'єкти»: every object as a list and on the map side by side, quick filters, add by a click on the map.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { loadObjects, loadTypes } from './objectsApi.js'
import { mountObjectsMap } from './objectsMap.js'
import { kindOfType } from './shotScript.js'
import ObjectEditor from './ObjectEditor.jsx'
import ObjectCard from './ObjectCard.jsx'

const QUICK = [
  ['all', 'Усі'], ['live', 'На сайті'], ['draft', 'Чернетки'], ['nophoto', 'Мало фото'], ['nopin', 'Без точки'],
]
const KINDS = [['', 'Будь-який тип'], ['house', 'Будинки'], ['flat', 'Квартири'], ['land', 'Ділянки'], ['biz', 'Комерція']]
const PAGE = 60
// search by number, title, address, owner's name or phone (any spacing) and the agent on it
const digits = (v) => String(v || '').replace(/\D/g, '')
const matches = (o, s) => {
  if (`${o.id} ${o.title} ${o.address} ${o.owner || ''} ${o.manager || ''}`.toLowerCase().includes(s)) return true
  const d = digits(s)
  return d.length >= 5 && digits(o.owner_phone).includes(d.slice(-9))
}

function ObjectsView({ openId = null }) {
  const [items, setItems] = useState(null)
  const [dict, setDict] = useState({ types: [], deals: [] })
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [quick, setQuick] = useState('all')
  const [kind, setKind] = useState('')
  const [deal, setDeal] = useState('')
  const sig = `${q}|${quick}|${kind}|${deal}`
  const [more, setMore] = useState({ sig: '', n: PAGE })
  const shown = more.sig === sig ? more.n : PAGE
  const setShown = (n) => setMore({ sig, n })
  const [adding, setAdding] = useState(false)
  const [open, setOpenRaw] = useState(() => (openId ? { id: openId } : null)) // {id} or {draft}
  // the open object lives in the address (#objects/785): a reload or a shared link opens it again
  const setOpen = useCallback((next) => {
    setOpenRaw(next)
    window.history.replaceState(null, '', `/crm/#objects${next?.id ? `/${next.id}` : ''}`)
  }, [])
  const [pane, setPane] = useState('list')
  const box = useRef(null)
  const map = useRef(null)

  const reload = useCallback(() => loadObjects().then(setItems).catch((e) => setError(e?.message || 'Об’єкти не завантажились.')), [])
  useEffect(() => { reload(); loadTypes().then(setDict).catch(() => {}) }, [reload])

  const list = useMemo(() => {
    if (!items) return []
    const s = q.trim().toLowerCase()
    return items.filter((o) => {
      if (s && !matches(o, s)) return false
      if (kind && kindOfType(o.type) !== kind) return false
      if (deal && o.deal !== deal) return false
      if (quick === 'live') return !o.archived
      if (quick === 'draft') return o.archived
      if (quick === 'nophoto') return o.photos < 5
      if (quick === 'nopin') return !(o.lat && o.lng)
      return true
    })
  }, [items, q, quick, kind, deal])
  const counts = useMemo(() => {
    const c = { all: 0, live: 0, draft: 0, nophoto: 0, nopin: 0 }
    for (const o of items || []) {
      c.all += 1
      c[o.archived ? 'draft' : 'live'] += 1
      if (o.photos < 5) c.nophoto += 1
      if (!(o.lat && o.lng)) c.nopin += 1
    }
    return c
  }, [items])

  useEffect(() => {
    let gone = false
    mountObjectsMap(box.current, {
      onOpen: (id) => setOpen({ id }),
      onAdd: (lat, lng) => { setAdding(false); setOpen({ draft: { latitude: lat, longitude: lng } }) },
    }).then((m) => { if (gone) m.destroy(); else map.current = m }).catch(() => setError('Карта не завантажилась.'))
    return () => { gone = true; map.current?.destroy() }
  }, [setOpen])
  useEffect(() => { map.current?.setItems(list) }, [list])
  useEffect(() => { map.current?.setAdding(adding) }, [adding])
  useEffect(() => { if (pane === 'map') window.setTimeout(() => map.current?.resize(), 30) }, [pane])

  const startAdd = () => { setAdding(true); setPane('map') }
  return (
    <div className={`crm-objects ${open ? 'has-editor' : ''} is-${pane}`}>
      <div className="crm-objects__bar">
        <label className="crm-search"><i className="ri-search-line" aria-hidden="true" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Пошук: назва, адреса, номер, власник або телефон" aria-label="Пошук об’єктів" />
        </label>
        <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Тип">{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <select value={deal} onChange={(e) => setDeal(e.target.value)} aria-label="Угода">
          <option value="">Продаж і оренда</option>{dict.deals.map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}
        </select>
        <button type="button" className="admin-button admin-button--secondary" onClick={startAdd} aria-pressed={adding}>
          <i className="ri-map-pin-add-line" aria-hidden="true" /> {adding ? 'Скасувати' : 'Додати на карті'}
        </button>
        <button type="button" className="admin-button admin-button--primary" onClick={() => setOpen({ draft: {} })}>
          <i className="ri-add-line" aria-hidden="true" /> Новий об’єкт
        </button>
      </div>
      <div className="crm-quick" role="group" aria-label="Швидкі фільтри">
        {QUICK.map(([k, l]) => (
          <button key={k} type="button" className={quick === k ? 'is-on' : ''} onClick={() => setQuick(k)}>{l} <b>{counts[k]}</b></button>
        ))}
      </div>
      <div className="crm-objects__panes" role="tablist" aria-label="Вигляд">
        <button type="button" role="tab" aria-selected={pane === 'list'} onClick={() => setPane('list')}>Список · {list.length}</button>
        <button type="button" role="tab" aria-selected={pane === 'map'} onClick={() => setPane('map')}>Карта</button>
      </div>
      {error ? <div className="admin-alert admin-alert--error" role="status">{error}</div> : null}

      <div className="crm-objects__split">
        <div className="crm-objects__list">
          {items == null ? <p className="crm-muted">Завантажую об’єкти…</p> : null}
          {items && !list.length ? <p className="crm-muted">Нічого не знайшлося. Змініть фільтр або додайте об’єкт.</p> : null}
          {list.slice(0, shown).map((o) => (
            <ObjectCard key={o.id} o={o} active={open?.id === o.id} onOpen={() => setOpen({ id: o.id })}
              onHover={(on) => map.current?.highlight(on ? o.id : null)} />
          ))}
          {list.length > shown ? <button type="button" className="admin-button admin-button--secondary crm-objects__more" onClick={() => setShown(shown + PAGE)}>Показати ще {Math.min(PAGE, list.length - shown)}</button> : null}
        </div>
        <div className={`crm-objects__map ${adding ? 'is-adding' : ''}`}>
          <div ref={box} className="crm-objects__canvas" />
          {adding ? <p className="crm-objects__hint">Клікніть місце об’єкта на карті <button type="button" onClick={() => setAdding(false)}>Скасувати</button></p> : null}
        </div>
      </div>

      {open ? (
        <>
          <button type="button" className="crm-editor__shade" aria-label="Закрити об’єкт" onClick={() => setOpen(null)} />
          <ObjectEditor key={open.id || 'new'} id={open.id} draft={open.draft} types={dict.types} deals={dict.deals}
            onSaved={reload} onClose={() => setOpen(null)} />
        </>
      ) : null}
    </div>
  )
}

export default ObjectsView
