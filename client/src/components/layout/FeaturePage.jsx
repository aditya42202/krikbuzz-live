import { useState } from 'react'
import { Menu, X } from 'lucide-react'
import { Link, NavLink } from 'react-router-dom'
import useAuth from '../../hooks/useAuth.js'

export default function FeaturePage({ children, title }) {
  const { user } = useAuth()
  const [theme] = useState(() => localStorage.getItem('krikbuzz-theme') || 'dark')
  const [mobileNav, setMobileNav] = useState(false)
  const profileName = user?.name || 'Profile'
  const profileInitial = profileName.charAt(0).toUpperCase()
  return (
    <main className="feature-page" data-theme={theme}>
      <header className="feature-header">
        <Link className="logo" to="/dashboard"><span className="logo-mark"><span /></span><span>Krikbuzz <b>Live</b></span></Link>
        <button
          className="feature-menu"
          type="button"
          aria-label={mobileNav ? 'Close navigation' : 'Open navigation'}
          aria-expanded={mobileNav}
          onClick={() => setMobileNav(open => !open)}
        >
          {mobileNav ? <X size={18} /> : <Menu size={18} />}
        </button>
        <nav className={mobileNav ? 'is-open' : ''} aria-label="Match centre navigation">
          <NavLink to="/dashboard" onClick={() => setMobileNav(false)}>Dashboard</NavLink>
          <NavLink to="/matches" onClick={() => setMobileNav(false)}>Live Matches</NavLink>
          <NavLink to="/scorecard" onClick={() => setMobileNav(false)}>Scorecard</NavLink>
          <NavLink to="/analytics" onClick={() => setMobileNav(false)}>Analytics</NavLink>
          <NavLink to="/history" onClick={() => setMobileNav(false)}>History</NavLink>
          <NavLink to="/notifications" onClick={() => setMobileNav(false)}>Notifications</NavLink>
          {user?.role === 'admin' && <NavLink to="/admin" onClick={() => setMobileNav(false)}>Admin</NavLink>}
        </nav>
        <Link className="feature-profile" to="/profile" aria-label={`Open ${profileName} profile`}>
          <span>{profileInitial}</span><strong>{profileName}</strong>
        </Link>
      </header>
      <section className="feature-content">
        <div className="feature-title"><span className="section-kicker">KRIKBUZZ LIVE</span><h1>{title}</h1></div>
        {children}
      </section>
    </main>
  )
}
