import { useCallback, useEffect, useMemo, useState } from 'react'
import { authService } from '../services/authService.js'
import { AuthContext } from './authContext.js'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  const clearSession = useCallback(() => {
    localStorage.removeItem('krikbuzz-user')
    localStorage.removeItem('krikbuzz-token')
    setUser(null)
  }, [])

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    const handleExpiredSession = () => {
      setUser(null)
      setLoading(false)
    }
    window.addEventListener('krikbuzz:session-expired', handleExpiredSession)

    const restoreSession = async () => {
      const token = localStorage.getItem('krikbuzz-token')
      if (!token) {
        if (active) setLoading(false)
        return
      }
      try {
        const { user: authenticatedUser } = await authService.me({ signal: controller.signal })
        if (active) {
          localStorage.setItem('krikbuzz-user', JSON.stringify(authenticatedUser))
          setUser(authenticatedUser)
        }
      } catch (error) {
        if (active && error.code !== 'ERR_CANCELED'
          && localStorage.getItem('krikbuzz-token') === token) clearSession()
      } finally {
        if (active) setLoading(false)
      }
    }
    restoreSession()
    return () => {
      active = false
      controller.abort()
      window.removeEventListener('krikbuzz:session-expired', handleExpiredSession)
    }
  }, [clearSession])

  const login = useCallback(nextUser => {
    localStorage.setItem('krikbuzz-user', JSON.stringify(nextUser))
    setUser(nextUser)
  }, [])

  const logout = useCallback(async () => {
    try {
      await authService.logout()
    } catch {
      console.warn('Logout request failed; local credentials will still be cleared.')
    } finally {
      clearSession()
    }
  }, [clearSession])

  const value = useMemo(() => ({
    user,
    loading,
    isAuthenticated: Boolean(user),
    login,
    logout,
  }), [user, loading, login, logout])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

