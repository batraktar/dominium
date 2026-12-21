// «Скрипт фото»: the phone camera full screen, a grid and an outline of the frame over it,
// a big line saying what to shoot now and how. Frames go one by one; each taken photo is uploaded at once.
import { useCallback, useEffect, useRef, useState } from 'react'
import ShotOutline from './ShotOutline.jsx'
import { scriptFor, KIND_LABEL } from './shotScript.js'
import { preparePhoto } from './photoPrep.js'
import useTilt from './useTilt.js'

function PhotoScript({ kind, done, onKind, onShot, onClose }) {
  const shots = scriptFor(kind)
  const firstOpen = Math.max(0, shots.findIndex((s) => !done[s.id]))
  const [at, setAt] = useState(firstOpen)
  const [proof, setProof] = useState(null) // {url, blob}
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [live, setLive] = useState(false)
  const [list, setList] = useState(false)
  const video = useRef(null)
  const stream = useRef(null)
  const picker = useRef(null)
  const tilt = useTilt(live)
  const shot = shots[at]
  const taken = shots.filter((s) => done[s.id]).length

  useEffect(() => {
    let off = false
    if (!navigator.mediaDevices?.getUserMedia) return undefined
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then((s) => {
        if (off) { s.getTracks().forEach((t) => t.stop()); return }
        stream.current = s
        if (video.current) video.current.srcObject = s
        setLive(true)
      })
      .catch(() => setError('Камера недоступна. Дозвольте камеру в браузері або знімайте кнопкою «Вибрати фото».'))
    return () => { off = true; stream.current?.getTracks().forEach((t) => t.stop()) }
  }, [])

  const nextOpen = useCallback((from) => {
    for (let i = 1; i <= shots.length; i += 1) {
      const j = (from + i) % shots.length
      if (!done[shots[j].id]) return j
    }
    return -1
  }, [done, shots])

  const snap = () => {
    const v = video.current
    if (!v || !v.videoWidth) return
    const c = document.createElement('canvas')
    c.width = v.videoWidth
    c.height = v.videoHeight
    c.getContext('2d').drawImage(v, 0, 0)
    c.toBlob((blob) => setProof({ blob, url: c.toDataURL('image/jpeg', 0.6) }), 'image/jpeg', 0.92)
  }
  const fromFile = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => setProof({ blob: file, url: reader.result })
    reader.readAsDataURL(file)
  }
  const keep = async () => {
    if (!proof || busy) return
    setBusy(true)
    setError('')
    try {
      const { file } = await preparePhoto(proof.blob, `${String(at + 1).padStart(2, '0')}-${shot.id}.jpg`)
      await onShot(shot, file)
      setProof(null)
      const n = nextOpen(at)
      if (n >= 0 && n !== at) setAt(n)
      else setAt(-1)
    } catch (e) {
      setError(e?.message || 'Фото не завантажилось. Спробуйте ще раз.')
    } finally { setBusy(false) }
  }

  const missing = shots.filter((s) => s.must && !done[s.id])
  if (at === -1 || !shot) {
    return (
      <div className="crm-shot crm-shot--done" role="dialog" aria-label="Скрипт фото завершено">
        <div className="crm-shot__end">
          <b>{taken} з {shots.length}</b>
          <h2>{missing.length ? 'Бракує обов’язкових кадрів' : 'Усі кадри зняті'}</h2>
          {missing.length ? <p>{missing.map((s) => s.title).join(' · ')}</p> : <p>Фото вже в об’єкті в порядку скрипту.</p>}
          <div className="crm-shot__endbtns">
            {missing.length ? <button type="button" className="admin-button admin-button--primary" onClick={() => setAt(shots.indexOf(missing[0]))}>Дознімати</button> : null}
            <button type="button" className="admin-button admin-button--secondary" onClick={onClose}>Готово</button>
          </div>
        </div>
      </div>
    )
  }

  const level = tilt == null ? null : Math.abs(tilt) < 2.5
  return (
    <div className="crm-shot" role="dialog" aria-label="Скрипт фото">
      <video ref={video} className="crm-shot__video" autoPlay playsInline muted />
      {proof ? <img className="crm-shot__proof" src={proof.url} alt="" /> : <ShotOutline outline={shot.outline} />}
      {!proof && tilt != null ? (
        <div className={`crm-shot__level ${level ? 'is-ok' : ''}`} style={{ '--tilt': `${Math.max(-25, Math.min(25, tilt))}deg` }} aria-hidden="true"><i /></div>
      ) : null}

      <header className="crm-shot__top">
        <button type="button" className="crm-shot__x" onClick={onClose} aria-label="Закрити"><i className="ri-close-line" /></button>
        <div className="crm-shot__say">
          <small>Кадр {at + 1} з {shots.length}{shot.must ? '' : ' · можна пропустити'}</small>
          <b>{shot.title}</b>
          <span>{shot.hint}</span>
        </div>
        <select className="crm-shot__kind" value={kind} onChange={(e) => onKind(e.target.value)} aria-label="Тип об’єкта">
          {Object.entries(KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </header>
      <p className="crm-shot__turn">Поверніть телефон горизонтально</p>
      {error ? <p className="crm-shot__err" role="alert">{error}</p> : null}

      <footer className="crm-shot__bar">
        <button type="button" className="crm-shot__ring" onClick={() => setList(!list)} aria-expanded={list} style={{ '--p': taken / shots.length }}>
          <span>{taken}/{shots.length}</span>
        </button>
        {proof ? (
          <>
            <button type="button" className="crm-shot__btn" onClick={() => setProof(null)}>Перезняти</button>
            <button type="button" className="crm-shot__btn crm-shot__btn--go" onClick={keep} disabled={busy}>{busy ? 'Завантажую…' : 'Беру'}</button>
          </>
        ) : (
          <>
            <button type="button" className="crm-shot__btn" onClick={() => { const n = nextOpen(at); setAt(n === -1 ? -1 : n) }}>Пропустити</button>
            <button type="button" className="crm-shot__shutter" onClick={live ? snap : () => picker.current?.click()} aria-label="Зняти кадр" />
            <button type="button" className="crm-shot__btn" onClick={() => picker.current?.click()}>Вибрати фото</button>
          </>
        )}
        <input ref={picker} type="file" accept="image/*" capture="environment" hidden onChange={fromFile} />
      </footer>

      {list ? (
        <ol className="crm-shot__list">
          {shots.map((s, i) => (
            <li key={s.id}>
              <button type="button" className={`${done[s.id] ? 'is-done' : ''} ${i === at ? 'is-now' : ''}`} onClick={() => { setAt(i); setList(false); setProof(null) }}>
                <i className={done[s.id] ? 'ri-checkbox-circle-fill' : 'ri-camera-line'} aria-hidden="true" />{s.title}{s.must ? '' : <small> необов’язково</small>}
              </button>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  )
}

export default PhotoScript
