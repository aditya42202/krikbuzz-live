import { useState } from 'react'
import { Activity, Bell, ChevronRight, LayoutDashboard, LogOut, Menu, Radio, Search, Settings, Sparkles, Target, Trophy, Users, X } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import useAuth from '../hooks/useAuth.js'

const navItems = [
  ['Overview', LayoutDashboard],
  ['Live Matches', Radio],
  ['Predictions', Target],
  ['Leaderboard', Trophy],
  ['Ask the Match', Sparkles],
  ['Fan Community', Users],
]

export default function Dashboard() {
  const { user, logout } = useAuth()
  const [active, setActive] = useState('Overview')
  const [mobileNav, setMobileNav] = useState(false)
  const navigate = useNavigate()
  const initials = user?.name?.split(' ').map(part => part[0]).join('').slice(0, 2).toUpperCase() || 'FAN'

  const signOut = async () => {
    await logout()
    navigate('/', { replace: true })
  }

  return (
    <main className="dashboard">
      <aside className={mobileNav ? 'sidebar open' : 'sidebar'}>
        <div className="sidebar-head"><Link className="logo" to="/"><span className="logo-mark"><span /></span><span>Krikbuzz <b>Live</b></span></Link><button className="sidebar-close" type="button" onClick={() => setMobileNav(false)} aria-label="Close menu"><X size={18} /></button></div>
        <nav aria-label="Dashboard navigation">
          {navItems.map(([label, Icon]) => <button className={active === label ? 'active' : ''} type="button" key={label} onClick={() => { setActive(label); setMobileNav(false) }}><Icon size={19} /><span>{label}</span></button>)}
        </nav>
        <div className="sidebar-profile"><span className="profile-avatar">{initials}</span><div><strong>{user?.name}</strong><small>{user?.role === 'admin' ? 'Administrator' : 'Fan account'}</small></div><Link to="/profile" aria-label="Profile"><Settings size={17} /></Link></div>
      </aside>
      {mobileNav && <button className="sidebar-backdrop" type="button" aria-label="Close navigation" onClick={() => setMobileNav(false)} />}

      <section className="dashboard-main">
        <header className="dashboard-header">
          <button className="mobile-menu" type="button" aria-label="Open menu" onClick={() => setMobileNav(true)}><Menu size={20} /></button>
          <div className="welcome"><small>KRIKBUZZ LIVE</small><h1>Welcome back, {user?.name?.split(' ')[0] || 'Fan'}</h1></div>
          <div className="header-actions">
            <button className="icon-button" type="button" aria-label="Search"><Search size={18} /></button>
            <button className="icon-button notification" type="button" aria-label="Notifications"><Bell size={18} /><span /></button>
            <Link className="header-profile" to="/profile"><span>{initials}</span><ChevronRight size={15} /></Link>
            <button className="icon-button" type="button" onClick={signOut} aria-label="Log out"><LogOut size={18} /></button>
          </div>
        </header>

        <div className="dashboard-grid">
          <section className="dash-card featured-match">
            <div className="card-heading"><div><span className="status-dot" /><b>Match Centre</b></div><span className="muted-label">AWAITING DATA</span></div>
            <div className="featured-scoreboard"><div className="score-team"><span className="team-badge ind">T1</span><div><small>Team 1</small><strong>No match selected</strong></div></div><div className="main-score"><small>LIVE SCORE</small><strong>— <em>/ —</em></strong><span>Waiting for match data</span></div><div className="score-team right"><div><small>Team 2</small><strong>No match selected</strong></div><span className="team-badge aus">T2</span></div></div>
            <div className="scoreboard-footer"><span><Radio size={14} /> No live feed</span><button type="button">Match centre <ChevronRight size={15} /></button></div>
          </section>

          <section className="dash-card prediction-card">
            <div className="card-heading"><div><Target size={16} /><b>Predictions</b></div><span className="premium-badge">WAITING</span></div>
            <div className="probability-placeholder"><div className="probability-ring"><span>—</span><small>confidence</small></div></div>
            <p>Prediction data will appear when a match is available.</p>
          </section>

          <section className="dash-card timeline-card">
            <div className="card-heading"><div><Activity size={16} /><b>Live Score</b></div><span className="muted-label">EMPTY</span></div>
            <div className="timeline-empty-state"><Radio size={18} /><div><strong>Waiting for match data</strong><p>Ball-by-ball events will appear here later.</p></div></div>
          </section>

          <section className="dash-card ai-card">
            <div className="card-heading"><div><Sparkles size={16} /><b>Ask the Match</b></div><span className="beta-label">COMING SOON</span></div>
            <div className="ai-empty"><span><Sparkles size={18} /></span><p>No match context is available yet.</p></div>
          </section>

          <section className="dash-card leaderboard-card">
            <div className="card-heading"><div><Trophy size={16} /><b>Leaderboard</b></div></div>
            <div className="chat-empty"><Trophy size={20} /><strong>No rankings yet</strong><p>Leaderboard data is not available.</p></div>
          </section>

          <section className="dash-card community-card-dash">
            <div className="card-heading"><div><Users size={16} /><b>Fan Community</b></div><span className="muted-label">0 ONLINE</span></div>
            <div className="chat-empty"><Users size={20} /><strong>Community is ready</strong><p>Fan chat will appear in a later phase.</p></div>
          </section>
        </div>
      </section>
    </main>
  )
}
