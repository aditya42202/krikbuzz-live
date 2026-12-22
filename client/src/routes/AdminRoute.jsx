import useAuth from '../hooks/useAuth.js'
import { Navigate } from 'react-router-dom'

export default function AdminRoute({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <main className="session-loading"><span className="loader" /><p>Restoring session...</p></main>
  return user?.role === 'admin' ? children : <Navigate to="/dashboard" replace />
}
