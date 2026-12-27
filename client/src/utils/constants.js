const configuredApiUrl = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '')

export const API_BASE_URL = configuredApiUrl
  || (import.meta.env.DEV
    ? 'http://localhost:5000'
    : (typeof window !== 'undefined' ? window.location.origin : ''))
export const APP_NAME = 'Krikbuzz Live'
