import { useState } from 'react'
import { Link } from 'react-router-dom'
import useAuth from '../../hooks/useAuth.js'

export default function FeaturePage({ children, title }) {
  const { user } = useAuth()
  const [theme] = useState(() => localStorage.getItem('krikbuzz-theme') || 'dark')
  return (
    <main className="feature-page" data-theme={theme}>
      <header className="feature-header">
        <Link className="logo" to="/dashboard"><span className="logo-mark"><span /></span><span>Krikbuzz <b>Live</b></span></Link>
        <nav aria-label="Match centre navigation">
          <Link to="/dashboard">Dashboard</Link>
          <Link to="/matches">Live Matches</Link>
          <Link to="/scorecard">Scorecard</Link>
          <Link to="/analytics">Analytics</Link>
          <Link to="/history">History</Link>
          {user?.role === 'admin' && <Link to="/admin">Admin</Link>}
        </nav>
        <Link className="feature-profile" to="/profile">{user?.name || 'Profile'}</Link>
      </header>
      <section className="feature-content">
        <div className="feature-title"><span className="section-kicker">KRIKBUZZ LIVE</span><h1>{title}</h1></div>
        {children}
      </section>
    </main>
  )
}
