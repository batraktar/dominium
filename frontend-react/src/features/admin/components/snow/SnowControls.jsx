// The controls of the «Сніг» tab: when it falls, how much and how fast, how the flakes look,
// how much settles on the blocks. Every change goes to the live preview at once.
const COLORS = [['#ffffff', 'Білий'], ['#e4f3ff', 'Крижаний'], ['#fff3df', 'Теплий'], ['#dfe6ee', 'Срібний']]

const LOOK_ICON = {
  dots: (
    <svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="12" cy="13" r="3.5" /><circle cx="27" cy="10" r="2.2" /><circle cx="20" cy="25" r="4.5" /><circle cx="31" cy="29" r="2.6" /><circle cx="9" cy="31" r="1.8" /></svg>
  ),
  crystals: (
    <svg viewBox="0 0 40 40" aria-hidden="true" className="sn-cr"><g transform="translate(20 20)">{[0, 60, 120].map((a) => (
      <g key={a} transform={`rotate(${a})`}><path d="M0-14V14M0-7l-4-4M0-7l4-4M0 7l-4 4M0 7l4 4" /></g>))}</g></svg>
  ),
  mix: (
    <svg viewBox="0 0 40 40" aria-hidden="true" className="sn-cr"><circle cx="9" cy="10" r="3" /><circle cx="31" cy="31" r="3.5" /><circle cx="10" cy="31" r="2" />
      <g transform="translate(24 15)">{[0, 60, 120].map((a) => (<g key={a} transform={`rotate(${a})`}><path d="M0-9V9M0-4l-3-3M0-4l3-3M0 4l-3 3M0 4l3 3" /></g>))}</g></svg>
  ),
}

function Range({ label, hint, value, min, max, step = 5, onChange, zeroText }) {
  const shown = value === 0 && zeroText ? zeroText : `${value}%`
  return (
    <label className="sn-range">
      <span className="sn-range__top"><b>{label}</b><output>{shown}</output></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))}
        style={{ '--fill': `${((value - min) / (max - min)) * 100}%` }} />
      {hint ? <small>{hint}</small> : null}
    </label>
  )
}

function Switch({ checked, onChange, children }) {
  return (
    <label className="sn-switch">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span aria-hidden="true"></span>{children}
    </label>
  )
}

function SnowControls({ form, limits, choices, set }) {
  const lim = (key) => limits[key] || [0, 100]
  return (
    <div className="sn-controls">
      <fieldset>
        <legend>Коли падає</legend>
        <div className="sn-modes" role="radiogroup" aria-label="Коли падає сніг">
          {choices.mode.map(([value, text]) => (
            <button key={value} type="button" role="radio" aria-checked={form.mode === value}
              className={form.mode === value ? 'is-on' : ''} onClick={() => set('mode', value)}>{text}</button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend>Скільки й як швидко</legend>
        <Range label="Кількість снігу" hint="100% — звичайний снігопад, 300% — завірюха" value={form.amount} min={lim('amount')[0]} max={lim('amount')[1]} onChange={(v) => set('amount', v)} />
        <Range label="Швидкість падіння" value={form.speed} min={lim('speed')[0]} max={lim('speed')[1]} onChange={(v) => set('speed', v)} />
        <Range label="Вітер" hint="0% — сніг падає рівно вниз" value={form.wind} min={lim('wind')[0]} max={lim('wind')[1]} onChange={(v) => set('wind', v)} zeroText="без вітру" />
      </fieldset>

      <fieldset>
        <legend>Вигляд сніжинок</legend>
        <div className="sn-looks" role="radiogroup" aria-label="Вигляд сніжинок">
          {choices.look.map(([value, text]) => (
            <button key={value} type="button" role="radio" aria-checked={form.look === value}
              className={form.look === value ? 'is-on' : ''} onClick={() => set('look', value)}
              style={{ '--flake': form.color }}>{LOOK_ICON[value]}<span>{text}</span></button>
          ))}
        </div>
        <Range label="Розмір" value={form.size} min={lim('size')[0]} max={lim('size')[1]} onChange={(v) => set('size', v)} />
        <Range label="Яскравість" hint="Менше — сніг прозоріший і спокійніший" value={form.opacity} min={lim('opacity')[0]} max={lim('opacity')[1]} onChange={(v) => set('opacity', v)} />
        <div className="sn-colors" role="group" aria-label="Колір снігу">
          {COLORS.map(([value, text]) => (
            <button key={value} type="button" className={form.color === value ? 'is-on' : ''} onClick={() => set('color', value)}
              aria-pressed={form.color === value} title={text}><i style={{ background: value }}></i>{text}</button>
          ))}
          <label className="sn-own" title="Свій колір">
            <input type="color" value={form.color} onChange={(e) => set('color', e.target.value)} aria-label="Свій колір снігу" />Свій
          </label>
        </div>
      </fieldset>

      <fieldset>
        <legend>Сніг на блоках</legend>
        <Range label="Скільки збирається на картках і кнопках" hint="0 — сніг не накопичується" value={form.pile} min={lim('pile')[0]} max={lim('pile')[1]} onChange={(v) => set('pile', v)} zeroText="не збирається" />
        <Switch checked={form.shake} onChange={(v) => set('shake', v)}>Струшувати сніг, коли наводять мишку чи торкаються</Switch>
        <Switch checked={form.near} onChange={(v) => set('near', v)}>Великі розмиті сніжинки на передньому плані</Switch>
      </fieldset>
    </div>
  )
}

export default SnowControls
