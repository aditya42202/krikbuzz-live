import { useState } from 'react'
import {
  Activity, BarChart3, Bell, ChevronRight, Crown,
  LayoutDashboard, Menu, MessageCircle, Radio, Search, Sparkles,
  Trophy, Users, X, ArrowUpRight, Play, Clock3, Target,
  Send, Settings, Heart, Share2
} from 'lucide-react'
import './App.css'

const navItems = [
  { label: 'Overview', icon: LayoutDashboard },
  { label: 'Live Matches', icon: Radio },
  { label: 'Predictions', icon: Target },
  { label: 'Leaderboard', icon: Trophy },
  { label: 'Ask the Match', icon: Sparkles },
  { label: 'Fan Community', icon: Users },
]

function Logo({ compact = false }) {
  return (
    <button className="logo" type="button" aria-label="Krikbuzz Live home">
      <span className="logo-mark"><span /></span>
      {!compact && <span>Krikbuzz <b>Live</b></span>}
    </button>
  )
}

export function Landing({ onOpenDashboard, onJoin }) {
  const [mobileNav, setMobileNav] = useState(false)
  return (
    <main className="landing">
      <nav className="landing-nav" aria-label="Primary navigation">
        <Logo />
        <div className={mobileNav ? 'nav-links open' : 'nav-links'}>
          <a href="/">Home</a>
          <a href="#matches">Live Matches</a>
          <a href="#matches">Upcoming Matches</a>
          <a href="#experience">Predictions</a>
          <a href="#community">Community</a>
        </div>
        <div className="nav-actions">
          <button className="icon-button" type="button" aria-label="Search"><Search size={18} /></button>
          <button className="ghost-button" type="button" onClick={onOpenDashboard}>Log in</button>
          <button className="primary-button" type="button" onClick={onJoin || onOpenDashboard}>Join Krikbuzz</button>
          <button className="landing-menu" type="button" aria-label="Open navigation" onClick={() => setMobileNav(!mobileNav)}>{mobileNav ? <X size={18} /> : <Menu size={18} />}</button>
        </div>
      </nav>

      <section className="hero">
        <div className="hero-content">
          <div className="eyebrow"><span className="pulse-dot" /> LIVE EVERY MOMENT</div>
          <h1>CRICKET IS MORE<br /><span>THAN A GAME.</span></h1>
          <p>Stay connected to every moment of cricket with live scores, match insights, predictions and more.</p>
          <div className="hero-actions">
            <a className="primary-button large" href="#matches">
              Explore Matches <ChevronRight size={18} />
            </a>
            <button className="watch-button" type="button" onClick={onJoin || onOpenDashboard}>
              <span><Play size={15} fill="currentColor" /></span> Join Krikbuzz
            </button>
          </div>
          <div className="hero-trust" aria-label="Platform preview">
            <span><Radio size={14} /> 0 live feeds</span>
            <span><Activity size={14} /> Match data ready</span>
            <span><Users size={14} /> Fan community</span>
          </div>
        </div>

        <div className="hero-panel" aria-label="Match preview">
          <div className="match-preview-head">
            <span className="live-label"><span /> LIVE PREVIEW</span>
            <span className="match-format">INTERNATIONAL</span>
          </div>
          <div className="preview-teams">
            <div className="team">
              <span className="team-badge ind">IND</span>
              <div><strong>India</strong><small>Data preview</small></div>
            </div>
            <div className="score-preview">
              <strong>— <small>/ —</small></strong>
              <span>Awaiting broadcast</span>
            </div>
            <div className="team right">
              <div><strong>Australia</strong><small>Data preview</small></div>
              <span className="team-badge aus">AUS</span>
            </div>
          </div>
          <div className="preview-progress"><span /></div>
          <div className="preview-meta">
            <span><Clock3 size={14} /> Match centre</span>
            <span><Radio size={14} /> 0 live feeds</span>
          </div>
        </div>

        <div className="floating-stat stat-one">
          <span className="stat-icon"><Activity size={16} /></span>
          <div><small>Win probability</small><strong>Live model</strong></div>
        </div>
        <div className="floating-stat stat-two">
          <span className="stat-icon lime"><Users size={16} /></span>
          <div><small>Fans online</small><strong>Community preview</strong></div>
        </div>
      </section>

      <section className="featured-section" id="matches">
        <div className="section-heading">
          <div><span className="section-kicker">MATCH CENTRE</span><h2>What&apos;s coming up</h2></div>
          <button className="text-button" type="button" onClick={onOpenDashboard}>View all matches <ArrowUpRight size={16} /></button>
        </div>
        <div className="featured-grid">
          {[
            ['INTERNATIONAL', 'India', 'Australia', 'Upcoming fixture', 'ind', 'aus'],
            ['T20 LEAGUE', 'Team A', 'Team B', 'Fixture placeholder', 'team-a', 'team-b'],
            ['DOMESTIC', 'North', 'South', 'Fixture placeholder', 'north', 'south'],
          ].map(([format, teamA, teamB, status, a, b]) => (
            <article className="fixture-card" key={teamA}>
              <div className="fixture-top"><span>{format}</span><span className="placeholder-label">PLACEHOLDER</span></div>
              <div className="fixture-teams">
                <div><span className={`mini-badge ${a}`}>{teamA.slice(0, 3).toUpperCase()}</span><strong>{teamA}</strong></div>
                <span className="versus">VS</span>
                <div><span className={`mini-badge ${b}`}>{teamB.slice(0, 3).toUpperCase()}</span><strong>{teamB}</strong></div>
              </div>
              <div className="fixture-status"><Clock3 size={14} /> {status} <button type="button" aria-label={`Open ${teamA} vs ${teamB}`} onClick={onOpenDashboard}><ChevronRight size={17} /></button></div>
            </article>
          ))}
        </div>
      </section>

      <section className="experience-section" id="experience">
        <div className="experience-copy">
          <span className="section-kicker">LIVE EXPERIENCE</span>
          <h2>The game, <span>deeper.</span></h2>
          <p>One calm, connected view for every moment—from the next over to the match-winning decision.</p>
          <div className="feature-list">
            {[
              [Activity, 'Ball-by-ball intelligence', 'Contextual insights delivered as the game unfolds'],
              [Sparkles, 'AI match commentary', 'A clear narrative for every turning point'],
              [BarChart3, 'Live predictions', 'Transparent probability updates, never guesswork'],
            ].map(([Icon, title, text]) => (
              <div className="feature-item" key={title}><span><Icon size={20} /></span><div><strong>{title}</strong><p>{text}</p></div></div>
            ))}
          </div>
        </div>
        <div className="experience-preview">
          <div className="preview-window-bar"><span /><span /><span /><b>Match Intelligence</b></div>
          <div className="preview-score">
            <div><span className="mini-badge ind">IND</span><strong>India</strong></div>
            <div className="preview-score-main"><small>Score preview</small><strong>— / —</strong><span>— overs</span></div>
            <div><strong>Australia</strong><span className="mini-badge aus">AUS</span></div>
          </div>
          <div className="ball-timeline">
            {[1,2,3,4,5,6].map((n) => <span key={n} className={n === 6 ? 'active' : ''}>{n}</span>)}
          </div>
          <div className="ai-comment"><Sparkles size={16} /><div><small>AI COMMENTARY</small><p>Waiting for match data to begin the live analysis.</p></div></div>
        </div>
      </section>

      <section className="community-section" id="community">
        <div className="community-card">
          <div className="community-copy"><span className="section-kicker">GLOBAL FAN COMMUNITY</span><h2>One match.<br />Millions of voices.</h2><p>Connect with cricket fans around the world in a focused, respectful match-day community.</p><button className="primary-button" type="button" onClick={onOpenDashboard}>Join the community <ChevronRight size={17} /></button></div>
          <div className="community-visual">
            {['AJ','RM','SK','NP','LK','DV'].map((initials, i) => <span className={`avatar avatar-${i}`} key={initials}>{initials}</span>)}
            <div className="chat-bubble one"><span className="bubble-avatar">JD</span><div><strong>J. Davis</strong><p>The atmosphere here is unreal.</p></div></div>
            <div className="chat-bubble two"><span className="bubble-avatar lime-avatar">MK</span><div><strong>M. Khan</strong><p>That was a huge moment.</p></div></div>
          </div>
        </div>
      </section>

      <footer className="footer">
        <Logo />
        <p>© 2026 Krikbuzz Live. Built for the love of cricket.</p>
        <div><a href="#matches">Matches</a><a href="#experience">Features</a><a href="#community">Community</a></div>
      </footer>
    </main>
  )
}

function Dashboard({ onClose }) {
  const [active, setActive] = useState('Overview')
  const [mobileNav, setMobileNav] = useState(false)
  const [liked, setLiked] = useState(false)

  return (
    <main className="dashboard">
      <aside className={mobileNav ? 'sidebar open' : 'sidebar'}>
        <div className="sidebar-head"><Logo /><button className="sidebar-close" type="button" onClick={() => setMobileNav(false)} aria-label="Close menu"><X size={18} /></button></div>
        <nav aria-label="Dashboard navigation">
          {navItems.map(({ label, icon: Icon }) => (
            <button className={active === label ? 'active' : ''} type="button" key={label} onClick={() => { setActive(label); setMobileNav(false) }}>
              <Icon size={19} /><span>{label}</span>{label === 'Live Matches' && <b className="nav-count">0</b>}
            </button>
          ))}
        </nav>
        <div className="sidebar-profile">
          <span className="profile-avatar">AP</span><div><strong>Alex Parker</strong><small>Free account</small></div>
          <button type="button" aria-label="Profile settings"><Settings size={17} /></button>
        </div>
      </aside>
      {mobileNav && <button className="sidebar-backdrop" type="button" aria-label="Close navigation" onClick={() => setMobileNav(false)} />}

      <section className="dashboard-main">
        <header className="dashboard-header">
          <button className="mobile-menu" type="button" aria-label="Open menu" onClick={() => setMobileNav(true)}><Menu size={20} /></button>
          <div className="welcome"><small>MONDAY, DECEMBER 22</small><h1>Welcome back, Alex</h1></div>
          <div className="header-actions">
            <button className="icon-button" type="button" aria-label="Search"><Search size={18} /></button>
            <button className="icon-button notification" type="button" aria-label="Notifications"><Bell size={18} /><span /></button>
            <button className="header-profile" type="button" onClick={onClose}><span>AP</span><ChevronRight size={15} /></button>
          </div>
        </header>

        <div className="dashboard-grid">
          <section className="dash-card featured-match">
            <div className="card-heading">
              <div><span className="status-dot" /> <b>Featured match</b></div>
              <button type="button" aria-label="Share match" onClick={() => setLiked(!liked)}>{liked ? <Heart size={16} fill="#00D99A" /> : <Share2 size={16} />}</button>
            </div>
            <div className="featured-scoreboard">
              <div className="score-team"><span className="team-badge ind">IND</span><div><small>Team A</small><strong>India</strong></div></div>
              <div className="main-score"><small>MATCH DATA</small><strong>— <em>/ —</em></strong><span>Awaiting live broadcast</span></div>
              <div className="score-team right"><div><small>Team B</small><strong>Australia</strong></div><span className="team-badge aus">AUS</span></div>
            </div>
            <div className="scoreboard-footer"><span><Radio size={14} /> No live feed</span><span><Clock3 size={14} /> Fixture preview</span><button type="button">Match centre <ChevronRight size={15} /></button></div>
          </section>

          <section className="dash-card prediction-card">
            <div className="card-heading"><div><Target size={16} /><b>Match prediction</b></div><span className="premium-badge"><Crown size={12} /> Preview</span></div>
            <div className="probability-placeholder"><div className="probability-ring"><span>—</span><small>confidence</small></div></div>
            <p>Prediction will appear when match data is available.</p>
            <button className="outline-button" type="button">View model <ChevronRight size={15} /></button>
          </section>

          <section className="dash-card timeline-card">
            <div className="card-heading"><div><Activity size={16} /><b>Ball-by-ball</b></div><span className="muted-label">PLACEHOLDER</span></div>
            <div className="empty-timeline">
              <div className="timeline-line" />
              {[1,2,3,4,5].map((n) => <span key={n} className={n === 5 ? 'latest' : ''}><b>{n}</b></span>)}
            </div>
            <div className="timeline-empty-state"><Radio size={18} /><div><strong>Waiting for the next match</strong><p>Ball events will appear here in real time.</p></div></div>
          </section>

          <section className="dash-card ai-card">
            <div className="card-heading"><div><Sparkles size={16} /><b>AI commentary</b></div><span className="beta-label">BETA</span></div>
            <div className="ai-empty"><span><Sparkles size={18} /></span><p>The live commentary feed is ready. Connect a match to begin.</p></div>
            <button className="outline-button" type="button"><Sparkles size={15} /> Ask the match</button>
          </section>

          <section className="dash-card leaderboard-card">
            <div className="card-heading"><div><Trophy size={16} /><b>Leaderboard</b></div><button type="button" aria-label="Open leaderboard"><ChevronRight size={16} /></button></div>
            <div className="leaderboard-list">
              {[['1','Maya R.','12,480'],['2','Arjun K.','11,920'],['3','Nina S.','10,860']].map(([rank,name,points]) => (
                <div key={rank}><span className={`rank rank-${rank}`}>{rank}</span><span className="leader-avatar">{name[0]}</span><strong>{name}</strong><b>{points}</b></div>
              ))}
            </div>
          </section>

          <section className="dash-card community-card-dash">
            <div className="card-heading"><div><MessageCircle size={16} /><b>Fan chat</b></div><span className="muted-label">0 ONLINE</span></div>
            <div className="chat-empty"><Users size={20} /><strong>Community preview</strong><p>Join when a live match begins.</p></div>
            <div className="chat-input"><input aria-label="Chat message" placeholder="Write a message…" disabled /><button type="button" aria-label="Send message" disabled><Send size={15} /></button></div>
          </section>
        </div>
      </section>
    </main>
  )
}

export default function App() {
  const [view, setView] = useState('landing')
  return view === 'landing'
    ? <Landing onOpenDashboard={() => setView('dashboard')} />
    : <Dashboard onClose={() => setView('landing')} />
}
