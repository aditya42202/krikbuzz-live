import axios from 'axios'

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000',
  headers: { 'Content-Type': 'application/json' },
  timeout: 10000,
})

api.interceptors.request.use(config => {
  const token = localStorage.getItem('krikbuzz-token')
  const isPublicAuthRequest = /^\/api\/auth\/(login|signup)(?:\?|$)/.test(config.url || '')
  if (token && !isPublicAuthRequest) {
    config.headers.Authorization = `Bearer ${token}`
    config.krikbuzzSessionToken = token
  }
  return config
})

api.interceptors.response.use(
  response => response,
  error => {
    if (error.response?.status === 401
      && error.config?.krikbuzzSessionToken
      && localStorage.getItem('krikbuzz-token') === error.config.krikbuzzSessionToken) {
      localStorage.removeItem('krikbuzz-token')
      localStorage.removeItem('krikbuzz-user')
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('krikbuzz:session-expired'))
      }
    }
    return Promise.reject(error)
  },
)
