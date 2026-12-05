import { useEffect, useState } from 'react'
import apiClient from '../../../shared/api/client.js'
import { apiEndpoints } from '../../../shared/api/endpoints.js'
import { LOCATION_OPTIONS } from '../constants/searchConfig.js'

const FALLBACK_OPTIONS = LOCATION_OPTIONS.map((name) => ({ label: name, value: name }))

export function toLocationOptions(payload) {
  const items = Array.isArray(payload?.items) ? payload.items : []
  return items
    .filter((item) => item?.name && Number(item.count) > 0)
    .map((item) => ({ label: item.name, value: item.name, count: Number(item.count) }))
}

export default function useLocationOptions(selected = '') {
  const [options, setOptions] = useState(FALLBACK_OPTIONS)

  useEffect(() => {
    let cancelled = false
    apiClient
      .get(apiEndpoints.propertyCities, { retry: 1 })
      .then(({ data }) => {
        const loaded = toLocationOptions(data)
        if (!cancelled && loaded.length) setOptions(loaded)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  if (selected && !options.some((option) => option.value === selected)) {
    return [{ label: selected, value: selected }, ...options]
  }
  return options
}
