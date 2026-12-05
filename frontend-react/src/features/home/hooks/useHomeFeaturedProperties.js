import { useEffect, useState } from 'react'
import { normalizeFeaturedProperty } from '../model/featuredPropertyModel.js'
import { loadHomeFeaturedMerged } from '../services/homeFeaturedApi.js'

export default function useHomeFeaturedProperties({ enabled = true } = {}) {
  const [featuredProperties, setFeaturedProperties] = useState([])

  useEffect(() => {
    if (!enabled) {
      return undefined
    }

    let cancelled = false
    const abortController = new AbortController()

    const loadFeaturedProperties = async () => {
      try {
        const merged = await loadHomeFeaturedMerged({
          signal: abortController.signal,
          limit: 3,
        })
        if (cancelled) return

        const normalized = merged.slice(0, 3).map(normalizeFeaturedProperty)
        if (normalized.length) {
          setFeaturedProperties(normalized)
        }
      } catch (error) {
        if (error?.name === 'AbortError') return
        // No cards when the API is unavailable: the section stays hidden.
      }
    }

    loadFeaturedProperties()

    return () => {
      cancelled = true
      abortController.abort()
    }
  }, [enabled])

  return featuredProperties
}
