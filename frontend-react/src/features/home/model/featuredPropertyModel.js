import { toFrontendPath, toMediaPath } from '../../../shared/utils/url.js'

// Bundled by Vite; a plain file URL under node --test.
const noPhotoUrl = new URL('../../../shared/assets/no-photo.svg', import.meta.url).href

const FEATURED_FALLBACK_DETAIL_URL = '/search/'

export function formatFeaturedPrice(value, dealTypeName, currencySymbol = '$') {
  const numeric = Number(value)
  if (!Number.isFinite(numeric) || numeric <= 0) return 'Ціна за запитом'

  const rounded = Math.round(numeric).toLocaleString('uk-UA')
  const symbol = currencySymbol || '$'
  if ((dealTypeName || '').toLowerCase() === 'оренда') {
    return `${rounded} ${symbol}/міс`
  }

  return `${rounded} ${symbol}`
}

export function normalizeFeaturedProperty(item) {
  const dealType = item?.deal_type?.name || 'Продаж'
  const mainImageUrl = item?.main_image?.url || item?.images?.[0]?.url

  return {
    id: item?.id ?? Math.random(),
    title: item?.title || 'Обʼєкт нерухомості',
    image: mainImageUrl ? toMediaPath(mainImageUrl, '') : noPhotoUrl,
    price: formatFeaturedPrice(
      item?.display_price ?? item?.price,
      dealType,
      item?.display_currency_symbol,
    ),
    address: item?.address || 'Адресу уточнюйте',
    rooms: item?.rooms || '-',
    area: item?.area || '-',
    dealType,
    detailUrl: toFrontendPath(
      item?.absolute_url || (item?.slug ? `/property/${item.slug}/` : FEATURED_FALLBACK_DETAIL_URL),
      FEATURED_FALLBACK_DETAIL_URL,
    ),
  }
}

export function mergeUniqueById(primary = [], fallback = [], limit = 3) {
  const merged = []
  const usedIds = new Set()

  const pushUnique = (item) => {
    if (!item || merged.length >= limit) return
    const itemId = item?.id

    if (itemId != null) {
      if (usedIds.has(itemId)) return
      usedIds.add(itemId)
    }

    merged.push(item)
  }

  primary.forEach(pushUnique)
  fallback.forEach(pushUnique)

  return merged.slice(0, limit)
}
