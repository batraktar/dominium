// Bundled by Vite; a plain file URL under node --test.
const noPhotoUrl = new URL('../../../shared/assets/no-photo.svg', import.meta.url).href

export const SORT_OPTIONS = [
  { value: 'date', label: 'За датою додавання' },
  { value: 'price_asc', label: 'За ціною (від дешевих)' },
  { value: 'price_desc', label: 'За ціною (від дорогих)' },
  { value: 'area_asc', label: 'За площею (від менших)' },
  { value: 'area_desc', label: 'За площею (від більших)' },
]

export const PER_PAGE_OPTIONS = [24, 48, 96]

// Fallback while /api/property-cities/ loads or when it is unavailable.
export const LOCATION_OPTIONS = [
  'Ужгород', 'Мукачево', 'Хуст', 'Берегове', 'Виноградів', 'Іршава', 'Свалява',
  'Тячів', 'Рахів', 'Перечин', 'Чоп',
]

export const CURRENCY_OPTIONS = [
  { code: 'USD', symbol: '$', label: 'USD ($)' },
  { code: 'EUR', symbol: '€', label: 'EUR (€)' },
  { code: 'UAH', symbol: '₴', label: 'UAH (₴)' },
]

export const PRICE_RANGE_CONFIG = {
  min: 0,
  max: 2000000,
  step: 5000,
}

export const AREA_RANGE_CONFIG = {
  min: 0,
  max: 5000,
  step: 10,
}

export const ROOMS_RANGE_CONFIG = {
  min: 0,
  max: 5,
  step: 1,
}

export const FALLBACK_IMAGE_URL = noPhotoUrl
