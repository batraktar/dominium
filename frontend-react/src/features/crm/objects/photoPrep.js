// Photo processing in the browser before upload: right way up (EXIF), at most 2400 px on the long side,
// JPEG ~1–2 MB instead of a 10 MB phone file, and a gentle auto-level for dark indoor shots.
// The server then stores it as WebP the way the site already does.
const MAX = 2400

async function bitmapOf(file) {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    const url = URL.createObjectURL(file)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      return img
    } finally { URL.revokeObjectURL(url) }
  }
}

// brightness of a small sample: 0..255
function meanLight(ctx, w, h) {
  const step = Math.max(1, Math.floor(Math.min(w, h) / 60))
  const { data } = ctx.getImageData(0, 0, w, h)
  let sum = 0
  let n = 0
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const i = (y * w + x) * 4
      sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]
      n += 1
    }
  }
  return n ? sum / n : 128
}

export async function preparePhoto(input, name = 'photo.jpg') {
  const src = await bitmapOf(input)
  const w0 = src.width
  const h0 = src.height
  const k = Math.min(1, MAX / Math.max(w0, h0))
  const w = Math.round(w0 * k)
  const h = Math.round(h0 * k)
  const probe = document.createElement('canvas')
  probe.width = 96
  probe.height = Math.max(1, Math.round((96 * h) / w))
  const pctx = probe.getContext('2d', { willReadFrequently: true })
  pctx.drawImage(src, 0, 0, probe.width, probe.height)
  const light = meanLight(pctx, probe.width, probe.height)
  // dark rooms get lifted up to +25%, bright shots stay as they are
  const lift = light < 110 ? Math.min(1.25, 118 / Math.max(light, 40)) : 1
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (lift > 1.01) ctx.filter = `brightness(${lift.toFixed(2)}) contrast(1.04)`
  ctx.drawImage(src, 0, 0, w, h)
  src.close?.()
  const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.86))
  const base = String(name).replace(/\.[^.]+$/, '') || 'photo'
  return {
    file: new File([blob], `${base}.jpg`, { type: 'image/jpeg' }),
    width: w, height: h, lifted: lift > 1.01, portrait: h > w,
  }
}
