// Horizon tilt of the phone in degrees while the camera is on (null where the browser gives no sensor).
// Landscape: the roll is beta; portrait: gamma. iOS only sends events after a tap grants motion access.
import { useEffect, useState } from 'react'

export default function useTilt(active) {
  const [tilt, setTilt] = useState(null)
  useEffect(() => {
    if (!active || typeof window.DeviceOrientationEvent === 'undefined') return undefined
    const on = (e) => {
      if (e.beta == null || e.gamma == null) return
      const angle = (window.screen.orientation?.angle ?? window.orientation ?? 0) % 180
      const value = angle === 0 ? e.gamma : e.beta * (angle === 90 ? 1 : -1)
      setTilt(Math.round(value * 10) / 10)
    }
    const start = () => window.addEventListener('deviceorientation', on)
    const ask = window.DeviceOrientationEvent.requestPermission
    if (typeof ask === 'function') {
      const once = () => { ask().then((r) => r === 'granted' && start()).catch(() => {}); window.removeEventListener('click', once) }
      window.addEventListener('click', once)
      return () => { window.removeEventListener('click', once); window.removeEventListener('deviceorientation', on) }
    }
    start()
    return () => window.removeEventListener('deviceorientation', on)
  }, [active])
  return tilt
}
