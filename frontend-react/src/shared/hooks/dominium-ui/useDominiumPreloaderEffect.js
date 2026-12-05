import { useEffect } from 'react'

// The splash used to wait for window "load" (every photo and map tile) plus
// 1.7 s, so on a slow phone the page stayed covered for many seconds. It now
// fades out as soon as React has painted the first screen.
const HIDE_AFTER_MS = 150
const FADE_MS = 300

export default function useDominiumPreloaderEffect() {
  useEffect(() => {
    const timeouts = []

    const hidePreloader = () => {
      document.querySelectorAll('#preloader').forEach((preloader) => {
        preloader.style.transitionDuration = `${FADE_MS}ms`
        preloader.classList.add('opacity-0', 'pointer-events-none')
        timeouts.push(window.setTimeout(() => preloader.remove(), FADE_MS))
      })
    }

    timeouts.push(window.setTimeout(hidePreloader, HIDE_AFTER_MS))

    return () => {
      timeouts.forEach((id) => window.clearTimeout(id))
    }
  }, [])
}
