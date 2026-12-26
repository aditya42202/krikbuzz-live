import axios from 'axios'

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000',
  headers: { 'Content-Type': 'application/json' },
  timeout: 10000,
  withCredentials: true,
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

let refreshRequest

api.interceptors.response.use(
  response => response,
  async error => {
    const originalRequest = error.config
    const isAuthRequest = /^\/api\/auth\/(login|signup|refresh)(?:\?|$)/.test(originalRequest?.url || '')
    if (error.response?.status === 401 && originalRequest?.krikbuzzSessionToken
      && !originalRequest.krikbuzzRetried && !isAuthRequest
      && localStorage.getItem('krikbuzz-token') === originalRequest.krikbuzzSessionToken) {
      originalRequest.krikbuzzRetried = true
      try {
        refreshRequest ||= api.post('/api/auth/refresh').finally(() => { refreshRequest = null })
        const { data } = await refreshRequest
        localStorage.setItem('krikbuzz-token', data.token)
        localStorage.setItem('krikbuzz-user', JSON.stringify(data.user))
        originalRequest.headers.Authorization = `Bearer ${data.token}`
        originalRequest.krikbuzzSessionToken = data.token
        return api(originalRequest)
      } catch {
        if (localStorage.getItem('krikbuzz-token') === originalRequest.krikbuzzSessionToken) {
          localStorage.removeItem('krikbuzz-token')
          localStorage.removeItem('krikbuzz-user')
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new Event('krikbuzz:session-expired'))
          }
        }
      }
    }
    if (error.response?.status === 401
      && originalRequest?.krikbuzzSessionToken
      && localStorage.getItem('krikbuzz-token') === originalRequest.krikbuzzSessionToken) {
      localStorage.removeItem('krikbuzz-token')
      localStorage.removeItem('krikbuzz-user')
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('krikbuzz:session-expired'))
      }
    }
    return Promise.reject(error)
  },
)
