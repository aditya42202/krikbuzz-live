const normalizeApiUrl = value => {
  const trimmed = (value || '').trim().replace(/\/+$/, '')
  if (!trimmed) return ''

  try {
    const url = new URL(trimmed)
    url.pathname = url.pathname.replace(/\/api\/?$/i, '').replace(/\/+$/, '') || '/'
    return url.origin + (url.pathname === '/' ? '' : url.pathname)
  } catch {
    return trimmed.replace(/\/api$/i, '')
  }
}

const configuredApiUrl = normalizeApiUrl(import.meta.env.VITE_API_URL)

export const API_BASE_URL = configuredApiUrl
  || (import.meta.env.DEV ? 'http://localhost:5000' : '')
export const APP_NAME = 'Krikbuzz Live'
