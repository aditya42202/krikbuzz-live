import { useEffect, useMemo, useState } from 'react'
import { authService } from '../services/authService.js'
import { AuthContext } from './authContext.js'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    const restoreSession = async () => {
      const token = localStorage.getItem('krikbuzz-token')
      if (!token) {
        if (active) setLoading(false)
        return
      }
      try {
        const { user: authenticatedUser } = await authService.me()
        if (active) {
          localStorage.setItem('krikbuzz-user', JSON.stringify(authenticatedUser))
          setUser(authenticatedUser)
        }
      } catch {
        localStorage.removeItem('krikbuzz-token')
        localStorage.removeItem('krikbuzz-user')
        if (active) setUser(null)
      } finally {
        if (active) setLoading(false)
      }
    }
    restoreSession()
    return () => { active = false }
  }, [])

  const login = nextUser => {
    localStorage.setItem('krikbuzz-user', JSON.stringify(nextUser))
    setUser(nextUser)
  }

  const logout = async () => {
    try {
      await authService.logout()
    } catch {
      // Local session cleanup is still required if the API is unavailable.
    } finally {
      localStorage.removeItem('krikbuzz-user')
      localStorage.removeItem('krikbuzz-token')
      setUser(null)
    }
  }

  const value = useMemo(() => ({
    user,
    loading,
    isAuthenticated: Boolean(user),
    login,
    logout,
  }), [user, loading])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

