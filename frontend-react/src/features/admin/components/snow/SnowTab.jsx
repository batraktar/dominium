// «Сніг»: the winter snow of the public site. The controls on the left, the real home page on
// the right with the snow redrawn live as the controls move; «Зберегти» puts it on the site
// (visitors see it within about a minute).
import { useCallback, useEffect, useRef, useState } from 'react'
import apiClient from '../../../../shared/api/client.js'
import { apiEndpoints } from '../../../../shared/api/endpoints.js'
import SnowControls from './SnowControls.jsx'
import './snow.css'

const PREVIEW_URL = '/?snowpreview=1'
const FIELDS = ['mode', 'amount', 'speed', 'wind', 'size', 'opacity', 'pile', 'look', 'color', 'shake', 'near']
const pick = (s) => Object.fromEntries(FIELDS.map((k) => [k, s[k]]))

function SnowTab() {
  const [data, setData] = useState(null)
  const [form, setForm] = useState(null)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const frame = useRef(null)

  const accept = useCallback((payload) => {
    setData(payload)
    setForm(pick(payload.settings))
  }, [])

  useEffect(() => {
    apiClient.get(apiEndpoints.adminSnow)
      .then((response) => accept(response.data))
      .catch((loadError) => setError(loadError?.message || 'Не вдалося завантажити налаштування снігу.'))
  }, [accept])

  const sendPreview = useCallback(() => {
    const win = frame.current?.contentWindow
    if (win && form) win.postMessage({ type: 'snow-config', settings: form }, window.location.origin)
  }, [form])

  useEffect(() => {
    const id = setTimeout(sendPreview, 120)
    return () => clearTimeout(id)
  }, [sendPreview])

  const set = (key, value) => { setNote(''); setForm((prev) => ({ ...prev, [key]: value })) }

  const save = async (body) => {
    setBusy(true)
    try {
      const response = await apiClient.postJson(apiEndpoints.adminSnow, body)
      accept(response.data)
      setNote(body.reset ? 'Повернуто стандартні налаштування.' : 'Збережено. На сайті зміниться протягом хвилини.')
      setError('')
    } catch (saveError) {
      setError(saveError?.message || 'Не вдалося зберегти.')
    } finally {
      setBusy(false)
    }
  }

  if (error && !form) return <div className="admin-alert admin-alert--error">{error}</div>
  if (!form) return <div className="sn-loading">Завантажуємо налаштування снігу…</div>

  const changed = JSON.stringify(form) !== JSON.stringify(pick(data.settings))
  const live = data.settings.active_now

  return (
    <section className="sn-tab">
      <form className="sn-card" onSubmit={(event) => { event.preventDefault(); save(form) }}>
        <div className="sn-head">
          <h3>Сніг на сайті</h3>
          <span className={`sn-state ${live ? 'is-live' : ''}`}><i></i>{live ? 'Зараз падає на сайті' : 'Зараз на сайті не падає'}</span>
        </div>
        <SnowControls form={form} limits={data.limits} choices={data.choices} set={set} />
        <div className="sn-actions">
          <button type="submit" className="admin-button" disabled={busy || !changed}>{busy ? 'Зберігаємо…' : 'Зберегти'}</button>
          <button type="button" className="admin-button admin-button--secondary" disabled={busy || !changed}
            onClick={() => { setForm(pick(data.settings)); setNote('') }}>Скасувати зміни</button>
          <button type="button" className="sn-reset" disabled={busy} onClick={() => save({ reset: true })}>Стандартні налаштування</button>
        </div>
        {note ? <p className="sn-note" role="status">{note}</p> : null}
        {error ? <p className="sn-error" role="alert">{error}</p> : null}
      </form>

      <div className="sn-preview">
        <div className="sn-preview__bar">
          <b>Прев’ю головної</b>
          <span>{changed ? 'Незбережені зміни: бачите тільки ви' : 'Так зараз налаштовано'}</span>
        </div>
        <iframe ref={frame} src={PREVIEW_URL} title="Прев’ю снігу на головній сторінці" onLoad={() => setTimeout(sendPreview, 600)} />
        <p className="sn-preview__tip">Наведіть мишку на картку в прев’ю: сніг струситься. Прокрутіть вниз, щоб побачити картки об’єктів.</p>
      </div>
    </section>
  )
}

export default SnowTab
