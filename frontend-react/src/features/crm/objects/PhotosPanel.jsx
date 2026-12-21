// Photos of one object: drop a pile of files (each is turned upright, resized, lifted if dark, then uploaded),
// drag to reorder, star the main one, or shoot by «Скрипт фото» with the camera.
import { useCallback, useEffect, useState } from 'react'
import { deletePhoto, loadPhotos, makeMain, reorderPhotos, uploadPhotos } from './objectsApi.js'
import { preparePhoto } from './photoPrep.js'
import { PHOTO_EDIT, scriptFor } from './shotScript.js'
import PhotoScript from './PhotoScript.jsx'

const memoKey = (id) => `crm-shots-${id}`
const readMemo = (id) => { try { return JSON.parse(window.localStorage.getItem(memoKey(id)) || '{}') } catch { return {} } }

function PhotosPanel({ objectId, kind: initialKind, onCount }) {
  const [photos, setPhotos] = useState([])
  const [state, setState] = useState(null) // {text, kind}
  const [over, setOver] = useState(false)
  const [drag, setDrag] = useState(null)
  const [script, setScript] = useState(false)
  const [kindPick, setKind] = useState(null)
  const kind = kindPick || initialKind
  const [shots, setShots] = useState(() => readMemo(objectId))

  const reload = useCallback(async () => {
    const list = await loadPhotos(objectId)
    setPhotos(list)
    onCount?.(list.length)
    return list
  }, [objectId, onCount])
  useEffect(() => {
    let off = false
    loadPhotos(objectId)
      .then((list) => { if (!off) { setPhotos(list); onCount?.(list.length) } })
      .catch(() => { if (!off) setState({ kind: 'error', text: 'Не вдалося завантажити фото.' }) })
    return () => { off = true }
  }, [objectId, onCount])

  const addFiles = async (files) => {
    const images = files.filter((f) => f.type.startsWith('image/'))
    if (!images.length) return
    const ready = []
    let lifted = 0
    for (let i = 0; i < images.length; i += 1) {
      setState({ kind: 'busy', text: `Обробляю фото ${i + 1} з ${images.length}…` })
      const p = await preparePhoto(images[i], images[i].name)
      if (p.lifted) lifted += 1
      ready.push(p.file)
    }
    const errors = []
    for (let i = 0; i < ready.length; i += 4) {
      setState({ kind: 'busy', text: `Завантажую ${Math.min(i + 4, ready.length)} з ${ready.length}…` })
      errors.push(...await uploadPhotos(objectId, ready.slice(i, i + 4)))
    }
    await reload()
    setState(errors.length
      ? { kind: 'error', text: `Не додано ${errors.length}: ${errors.map((e) => e.error).filter(Boolean).join('; ')}` }
      : { kind: 'success', text: `Додано ${ready.length} фото${lifted ? `, ${lifted} темних висвітлено` : ''}.` })
  }
  const onDrop = (event) => {
    event.preventDefault()
    setOver(false)
    if (event.dataTransfer.files?.length) addFiles(Array.from(event.dataTransfer.files)).catch((e) => setState({ kind: 'error', text: e.message }))
  }

  const move = async (from, to) => {
    if (from === to) return
    const next = [...photos]
    const [m] = next.splice(from, 1)
    next.splice(to, 0, m)
    setPhotos(next)
    try { await reorderPhotos(objectId, next.map((p) => p.id)) } catch { await reload() }
  }
  const remove = async (id) => { if (window.confirm("Видалити це фото з об’єкта?")) { await deletePhoto(id); await reload() } }
  const star = async (id) => { await makeMain(id); setPhotos((l) => l.map((p) => ({ ...p, is_main: p.id === id }))) }

  // one script frame taken: upload it and remember which photo answered which frame
  const onShot = async (shot, file) => {
    const before = new Set(photos.map((p) => p.id))
    const errors = await uploadPhotos(objectId, [file])
    if (errors.length) throw new Error(errors[0].error || 'Фото не прийнято.')
    const list = await reload()
    const fresh = list.find((p) => !before.has(p.id))
    const memo = { ...readMemo(objectId), [shot.id]: fresh?.id || true }
    window.localStorage.setItem(memoKey(objectId), JSON.stringify(memo))
    setShots(memo)
  }
  // after the script the frames stand in script order at the front, the rest after them
  const closeScript = async () => {
    setScript(false)
    const order = scriptFor(kind).map((s) => shots[s.id]).filter((v) => typeof v === 'number')
    if (!order.length) return
    const ids = photos.map((p) => p.id)
    const sorted = [...order.filter((id) => ids.includes(id)), ...ids.filter((id) => !order.includes(id))]
    if (sorted.join() !== ids.join()) { await reorderPhotos(objectId, sorted); await reload() }
  }

  const plan = scriptFor(kind)
  const doneCount = plan.filter((s) => shots[s.id]).length
  return (
    <section className="crm-photos">
      <div className="crm-photos__head">
        <h3>Фото <small>{photos.length}</small></h3>
        {PHOTO_EDIT ? (
          <button type="button" className="admin-button admin-button--primary" onClick={() => setScript(true)}>
            <i className="ri-camera-lens-line" aria-hidden="true" /> Скрипт фото <small>{doneCount}/{plan.length}</small>
          </button>
        ) : null}
      </div>
      {PHOTO_EDIT ? null : <p className="crm-photos__off">Додавання і зміна фото тут поки вимкнені — фото, як і раніше, у Realtsoft.</p>}
      {PHOTO_EDIT ? <label className={`crm-drop ${over ? 'is-over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={onDrop}>
        <i className="ri-upload-cloud-2-line" aria-hidden="true" />
        <b>Перетягніть фото сюди</b>
        <span>або натисніть, щоб вибрати. Поверну як треба, стисну для швидкого завантаження і висвітлю темні.</span>
        <input type="file" accept="image/*" multiple hidden onChange={(e) => { addFiles(Array.from(e.target.files || [])); e.target.value = '' }} />
      </label> : null}
      {state ? <p className={`crm-photos__state is-${state.kind}`} role="status">{state.text}</p> : null}
      {photos.length ? (
        <ol className="crm-photos__grid">
          {photos.map((p, i) => (
            <li key={p.id} draggable={PHOTO_EDIT} onDragStart={() => setDrag(i)} onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); e.stopPropagation(); if (PHOTO_EDIT && drag != null) move(drag, i); setDrag(null) }}
              className={p.is_main ? 'is-main' : ''}>
              <img src={p.url} alt="" loading="lazy" />
              <span className="crm-photos__n">{i + 1}</span>
              {PHOTO_EDIT ? <div className="crm-photos__acts">
                <button type="button" onClick={() => star(p.id)} aria-label="Зробити головним" title="Головне"><i className={p.is_main ? 'ri-star-fill' : 'ri-star-line'} /></button>
                <button type="button" onClick={() => remove(p.id)} aria-label="Видалити фото" title="Видалити"><i className="ri-delete-bin-line" /></button>
              </div> : null}
            </li>
          ))}
        </ol>
      ) : null}
      {PHOTO_EDIT && script ? <PhotoScript kind={kind} done={shots} onKind={setKind} onShot={onShot} onClose={closeScript} /> : null}
    </section>
  )
}

export default PhotosPanel
