// Left page of the object editor spread (chosen block «Редагування об’єкта» from variant C):
// the main photo large, the other photos as a strip, and the real map where the object is.
import LocationPicker from './LocationPicker.jsx'

function EditorSpreadAside({ images, title, siteUrl, latitude, longitude, onLocation }) {
  const main = images.find((image) => image.is_main) || images[0]
  return (
    <aside className="admin-spread__aside">
      <figure className="admin-spread__photo">
        {main ? <img src={main.url} alt={title || ''} /> : <span className="admin-spread__nophoto"><i className="ri-image-add-line" /> Фото ще немає</span>}
        {images.length ? <figcaption>{images.length} фото · головне перше</figcaption> : null}
      </figure>
      {images.length > 1 ? (
        <div className="admin-spread__thumbs">
          {images.slice(0, 6).map((image) => <img key={image.id} src={image.url} alt="" className={image === main ? 'is-main' : ''} />)}
        </div>
      ) : null}
      <LocationPicker latitude={latitude} longitude={longitude} onChange={onLocation} />
      {siteUrl ? <a className="admin-spread__site" href={siteUrl} target="_blank" rel="noopener noreferrer">Відкрити на сайті ↗</a> : null}
    </aside>
  )
}

export default EditorSpreadAside
