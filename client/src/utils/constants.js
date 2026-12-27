const configuredApiUrl = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '')

export const API_BASE_URL = configuredApiUrl
  || (import.meta.env.DEV ? 'http://localhost:5000' : 'https://krikbuzz-live-5gwy.onrender.com')
export const APP_NAME = 'Krikbuzz Live'
