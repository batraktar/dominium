// The running settlement names on the home page: speed and the owner's own SVG/PNG icons
// that go between the names (in turn). Without icons the site shows the ✦ star.
import { useEffect, useState } from 'react'
import apiClient from '../../../../shared/api/client.js'
import { apiEndpoints } from '../../../../shared/api/endpoints.js'

function MarqueeSettings() {
  const [data, setData] = useState({ speed: 90, range: [30, 240], icons: [] })
  const [speed, setSpeed] = useState(90)
  const [state, setState] = useState({ busy: false, error: '', note: '' })

  const take = (response) => { setData(response.data); setSpeed(response.data.speed) }
  useEffect(() => { apiClient.get(apiEndpoints.siteDesignMarquee).then(take).catch(() => setState((s) => ({ ...s, error: 'Не вдалося завантажити налаштування стрічки.' }))) }, [])

  const run = async (job, note) => {
    setState({ busy: true, error: '', note: '' })
    try { take(await job()); setState({ busy: false, error: '', note }) } catch (e) {
      setState({ busy: false, error: e?.data?.error || e?.message || 'Не вдалося.', note: '' })
    }
  }
  const upload = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const form = new FormData()
    form.append('file', file)
    run(() => apiClient.postForm(apiEndpoints.siteDesignMarquee, form), `Додали «${file.name}». На сайті — після оновлення сторінки.`)
  }
  const remove = (icon) => run(() => apiClient.request(apiEndpoints.siteDesignMarqueeIcon(icon.id), { method: 'DELETE', csrf: true }), 'Значок прибрали.')
  const saveSpeed = () => speed !== data.speed && run(() => apiClient.postJson(apiEndpoints.siteDesignMarquee, { speed }), 'Швидкість збережено.')

  return (
    <section className="admin-panel admin-marquee">
      <header className="admin-panel__head">
        <div>
          <h2>Стрічка міст на головній</h2>
          <p>Між назвами міст по черзі стоять ваші значки. SVG або PNG, квадратні, до 1 МБ (SVG до 300 КБ). Без значків — зірочка ✦.</p>
        </div>
      </header>
      {state.error ? <div className="admin-alert admin-alert--error" role="status">{state.error}</div> : null}
      {state.note ? <div className="admin-alert admin-alert--success" role="status">{state.note}</div> : null}

      <div className="admin-marquee__preview" aria-label="Як виглядає стрічка">
        <span>Ужгород</span>{data.icons[0] ? <img src={data.icons[0].url} alt="" /> : <i>✦</i>}
        <span>Мукачево</span>{data.icons[1 % Math.max(1, data.icons.length)] ? <img src={data.icons[1 % data.icons.length].url} alt="" /> : <i>✦</i>}
        <span>Хуст</span>
      </div>

      <ul className="admin-marquee__icons">
        {data.icons.map((icon) => (
          <li key={icon.id}>
            <img src={icon.url} alt="" />
            <span title={icon.name}>{icon.name}</span>
            <button type="button" className="admin-icon-button" onClick={() => remove(icon)} disabled={state.busy} aria-label={`Прибрати ${icon.name}`}>
              <i className="ri-delete-bin-line" />
            </button>
          </li>
        ))}
        <li className="admin-marquee__add">
          <label>
            <i className="ri-upload-2-line" aria-hidden="true" /> Додати SVG або PNG
            <input type="file" accept=".svg,.png,image/svg+xml,image/png" onChange={upload} disabled={state.busy} />
          </label>
        </li>
      </ul>

      <label className="admin-marquee__speed">
        <span>Швидкість: одне коло за <b>{speed} с</b> {speed >= 120 ? '(повільно)' : speed <= 50 ? '(швидко)' : ''}</span>
        <input type="range" min={data.range[0]} max={data.range[1]} step="5" value={speed}
          onChange={(e) => setSpeed(Number(e.target.value))} onPointerUp={saveSpeed} onKeyUp={saveSpeed} onBlur={saveSpeed} />
      </label>
    </section>
  )
}

export default MarqueeSettings
