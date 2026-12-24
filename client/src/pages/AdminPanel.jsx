import { useCallback, useEffect, useState } from 'react'
import { Activity, Database, RefreshCw, Server, Users } from 'lucide-react'
import FeaturePage from '../components/layout/FeaturePage.jsx'
import { adminService } from '../services/adminService.js'
import useAuth from '../hooks/useAuth.js'

export default function AdminPanel() {
  const { user } = useAuth()
  const [data, setData] = useState(null)
  const [accounts, setAccounts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [controlError, setControlError] = useState('')
  const [userError, setUserError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const [monitoring, users] = await Promise.all([
        adminService.monitoring(),
        adminService.users(),
      ])
      setData(monitoring)
      setAccounts(users)
      setError('')
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to load administrator monitoring data.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void Promise.resolve().then(load) }, [load])

  const control = async action => {
    if (!data?.demoMatch?.matchId) return
    setBusy(true)
    setControlError('')
    try {
      await adminService.controlSimulator(data.demoMatch.matchId, action)
      await load()
    } catch (requestError) {
      setControlError(requestError.response?.data?.message || 'Simulator control request failed.')
    } finally {
      setBusy(false)
    }
  }

  const toggleUser = async account => {
    setUserError('')
    try {
      const updated = await adminService.updateUserStatus(account.id, !account.isActive)
      setAccounts(previous => previous.map(item => item.id === updated.id ? updated : item))
    } catch (requestError) {
      setUserError(requestError.response?.data?.message || 'Unable to update account status.')
    }
  }

  const rows = data ? [
    ['Registered users', data.statistics.totalUsers, Users],
    ['Total matches', data.statistics.totalMatches, Activity],
    ['Persisted balls', data.statistics.totalBalls, Activity],
    ['MongoDB', data.database.status, Database],
    ['Backend', data.backend.status, Server],
    ['Demo match', data.demoMatch?.status || 'unavailable', Activity],
    ['Simulator', data.simulator.running ? 'running' : 'stopped', Activity],
    ['Last generated ball', data.lastGeneratedBall?.timestamp ? new Date(data.lastGeneratedBall.timestamp).toLocaleString() : 'No deliveries', Activity],
  ] : []

  return (
    <FeaturePage title="Admin Panel">
      <div className="admin-refresh"><span>Monitoring from live backend services</span><button type="button" onClick={load} disabled={loading}><RefreshCw size={15} /> Refresh</button></div>
      {error && <div className="feature-error" role="alert"><span>{error}</span><button type="button" onClick={load}>Retry</button></div>}
      {controlError && <p className="feature-error-text" role="alert">{controlError}</p>}
      {loading && !data ? <div className="feature-skeleton" role="status">Loading monitoring data…</div> : data && (
        <>
          <div className="admin-stat-grid">
            {rows.map(([label, value, Icon]) => (
              <article className="feature-card admin-stat-card" key={label}>
                <Icon size={20} /><span>{label}</span><strong>{value}</strong>
              </article>
            ))}
          </div>
          <section className="feature-card admin-controls">
            <div><h2>Demo simulator controls</h2><p>Controls require server-side administrator authorization. Starting a completed demo creates a new match record.</p></div>
            <div className="admin-control-buttons">
              <button type="button" disabled={busy || !data.demoMatch} onClick={() => control('start')}>Start / Resume</button>
              <button type="button" disabled={busy || !data.demoMatch || !data.simulator.running} onClick={() => control('pause')}>Pause</button>
              <button type="button" disabled={busy || !data.demoMatch || !data.simulator.running} onClick={() => control('stop')}>Stop</button>
            </div>
            <small>Backend uptime: {data.backend.uptimeSeconds}s · Match: {data.demoMatch?.matchId || 'unavailable'}</small>
          </section>
          <section className="feature-card admin-users">
            <div className="admin-users-heading"><div><h2>User management</h2><p>Active status changes are enforced by the authentication middleware.</p></div><span>{accounts.length} accounts shown</span></div>
            {userError && <p className="feature-error-text" role="alert">{userError}</p>}
            <div className="feature-table-wrap">
              <table>
                <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Joined</th><th>Action</th></tr></thead>
                <tbody>{accounts.map(account => (
                  <tr key={account.id}>
                    <th>{account.name}</th><td>{account.email}</td><td>{account.role}</td>
                    <td>{account.isActive ? 'Active' : 'Disabled'}</td>
                    <td>{new Date(account.createdAt).toLocaleDateString()}</td>
                    <td><button type="button" disabled={busy || String(user?.id) === String(account.id)} onClick={() => toggleUser(account)}>{account.isActive ? 'Disable' : 'Enable'}</button></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </FeaturePage>
  )
}
