import { useEffect, useState } from 'react'
import {
  Activity, BarChart3, ChevronRight, Menu, Radio, Search, Sparkles,
  Users, X, ArrowUpRight, Play, Clock3, History, Target
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { matchService } from './services/matchService.js'
import './App.css'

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
  const [matches, setMatches] = useState([])
  const [recentBalls, setRecentBalls] = useState([])
  const [loadingMatches, setLoadingMatches] = useState(true)
  const [matchError, setMatchError] = useState('')
  const [reloadMatches, setReloadMatches] = useState(0)
  const match = matches.find(item => item.status === 'live') || matches[0] || null

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    const load = async () => {
      try {
        const available = await matchService.list({ signal: controller.signal })
        if (!active) return
        setMatches(available)
        const selected = available.find(item => item.status === 'live') || available[0]
        const balls = selected
          ? await matchService.balls(selected.matchId, Math.max(0, Number(selected.lastBallSeq || 0) - 5), { signal: controller.signal })
          : []
        if (active) {
          setRecentBalls(balls)
          setMatchError('')
        }
      } catch (error) {
        if (active && error.code !== 'ERR_CANCELED') {
          setMatchError(error.response?.data?.message || 'Match data is temporarily unavailable.')
        }
      } finally {
        if (active) setLoadingMatches(false)
      }
    }
    load()
    return () => {
      active = false
      controller.abort()
    }
  }, [reloadMatches])

  return (
    <main className="landing">
      <nav className="landing-nav" aria-label="Primary navigation">
        <Logo />
        <div className={mobileNav ? 'nav-links open' : 'nav-links'}>
          <a href="/">Home</a>
          <a href="#matches">Live Matches</a>
          <a href="#matches">Upcoming Matches</a>
          <a href="#experience">Match Insights</a>
          <Link to="/history">Match History</Link>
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
          <p>Stay connected to every delivery with live scores, player figures, innings scorecards and match history.</p>
          <div className="hero-actions">
            <a className="primary-button large" href="#matches">
              Explore Matches <ChevronRight size={18} />
            </a>
            <button className="watch-button" type="button" onClick={onJoin || onOpenDashboard}>
              <span><Play size={15} fill="currentColor" /></span> Join Krikbuzz
            </button>
          </div>
          <div className="hero-trust" aria-label="Platform preview">
            <span><Radio size={14} /> {match?.status === 'live' ? 'Live match' : 'No live match'}</span>
            <span><Activity size={14} /> {loadingMatches ? 'Loading match data' : `${matches.length} matches`}</span>
            <span><Users size={14} /> Persisted ball feed</span>
          </div>
        </div>

        <div className="hero-panel" aria-label="Match preview">
          <div className="match-preview-head">
            <span className="live-label"><span /> LIVE PREVIEW</span>
            <span className="match-format">INTERNATIONAL</span>
          </div>
          <div className="preview-teams">
            <div className="team">
              <span className="team-badge ind">{match?.battingTeam?.slice(0, 3).toUpperCase() || '—'}</span>
              <div><strong>{match?.battingTeam || 'Match data'}</strong><small>{match?.status || (loadingMatches ? 'Loading' : 'Unavailable')}</small></div>
            </div>
            <div className="score-preview">
              <strong>{match ? `${match.totalRuns}<small> / ${match.totalWickets}</small>` : '—'}</strong>
              <span>{match ? `${match.overs} overs` : (matchError || 'No match available')}</span>
            </div>
            <div className="team right">
              <div><strong>{match?.bowlingTeam || 'Backend data'}</strong><small>{match?.venue || 'No fixture data'}</small></div>
              <span className="team-badge aus">{match?.bowlingTeam?.slice(0, 3).toUpperCase() || '—'}</span>
            </div>
          </div>
          <div className="preview-progress"><span style={{ width: `${match ? Math.min(100, (match.legalBalls / (match.totalOvers * 6)) * 100) : 0}%` }} /></div>
          <div className="preview-meta">
            <span><Clock3 size={14} /> {match?.status || 'Match centre'}</span>
            <span><Radio size={14} /> {match?.lastBallSeq || 0} persisted deliveries</span>
          </div>
        </div>

        <div className="floating-stat stat-one">
          <span className="stat-icon"><Activity size={16} /></span>
          <div><small>Live run rate</small><strong>{match ? Number(match.runRate || 0).toFixed(2) : '—'}</strong></div>
        </div>
        <div className="floating-stat stat-two">
          <span className="stat-icon lime"><BarChart3 size={16} /></span>
          <div><small>Available matches</small><strong>{loadingMatches ? '—' : matches.length}</strong></div>
        </div>
      </section>

      <section className="featured-section" id="matches">
        <div className="section-heading">
          <div><span className="section-kicker">MATCH CENTRE</span><h2>Matches from the backend</h2></div>
          <Link className="text-button" to="/matches">View all matches <ArrowUpRight size={16} /></Link>
        </div>
        {matchError && <div className="feature-error" role="alert"><span>{matchError}</span><button type="button" onClick={() => { setLoadingMatches(true); setReloadMatches(value => value + 1) }}>Retry</button></div>}
        {loadingMatches ? <div className="feature-skeleton">Loading match data…</div> : matches.length ? (
          <div className="featured-grid">
            {matches.slice(0, 3).map(item => (
              <article className="fixture-card" key={item.matchId}>
                <div className="fixture-top"><span>MATCH CENTRE</span><span className="placeholder-label">{item.status}</span></div>
                <div className="fixture-teams">
                  <div><span className="mini-badge ind">{item.battingTeam.slice(0, 3).toUpperCase()}</span><strong>{item.battingTeam}</strong></div>
                  <span className="versus">{item.totalRuns}/{item.totalWickets}</span>
                  <div><span className="mini-badge aus">{item.bowlingTeam.slice(0, 3).toUpperCase()}</span><strong>{item.bowlingTeam}</strong></div>
                </div>
                <div className="fixture-status"><Clock3 size={14} /> {item.overs} overs · {item.venue} <button type="button" aria-label={`Open ${item.title}`} onClick={onOpenDashboard}><ChevronRight size={17} /></button></div>
              </article>
            ))}
          </div>
        ) : !matchError && <div className="match-empty-state"><Radio size={22} /><strong>No matches available</strong><p>The match centre will show records as soon as the backend has them.</p></div>}
      </section>

      <section className="experience-section" id="experience">
        <div className="experience-copy">
          <span className="section-kicker">LIVE EXPERIENCE</span>
          <h2>The game, <span>deeper.</span></h2>
          <p>One connected view for verified match data—from individual deliveries to complete innings history.</p>
          <div className="feature-list">
            {[
              [Activity, 'Persisted ball-by-ball', 'Follow the actual delivery sequence and outcomes'],
              [BarChart3, 'Complete scorecards', 'Player figures calculated from saved balls'],
              [History, 'Match history', 'Review completed demo cycles and historical innings'],
            ].map(([Icon, title, text]) => (
              <div className="feature-item" key={title}><span><Icon size={20} /></span><div><strong>{title}</strong><p>{text}</p></div></div>
            ))}
          </div>
        </div>
        <div className="experience-preview">
          <div className="preview-window-bar"><span /><span /><span /><b>Match Intelligence</b></div>
          <div className="preview-score">
            <div><span className="mini-badge ind">{match?.battingTeam?.slice(0, 3).toUpperCase() || '—'}</span><strong>{match?.battingTeam || 'No match'}</strong></div>
            <div className="preview-score-main"><small>Persisted score</small><strong>{match ? `${match.totalRuns} / ${match.totalWickets}` : '—'}</strong><span>{match ? `${match.overs} overs` : 'Match not available'}</span></div>
            <div><strong>{match?.bowlingTeam || '—'}</strong><span className="mini-badge aus">{match?.bowlingTeam?.slice(0, 3).toUpperCase() || '—'}</span></div>
          </div>
          <div className="ball-timeline">
            {recentBalls.length ? recentBalls.map(ball => <span key={ball.seq} className={ball.wicket ? 'active' : ''}>{ball.wicket ? 'W' : ball.totalRuns}</span>) : <span className="timeline-empty">Saved deliveries will appear here</span>}
          </div>
          <div className="ai-comment"><Sparkles size={16} /><div><small>LAST SAVED DELIVERY</small><p>{recentBalls[recentBalls.length - 1]?.commentary || 'No delivery has been persisted yet.'}</p></div></div>
        </div>
      </section>

      <section className="community-section" id="community">
        <div className="community-card">
          <div className="community-copy"><span className="section-kicker">MATCH RECORDS</span><h2>Every innings.<br />Kept in history.</h2><p>Review completed matches with innings totals, player scorecards, over summaries and persisted delivery outcomes.</p><Link className="primary-button" to="/history">Browse match history <ChevronRight size={17} /></Link></div>
          <div className="community-visual">
            <div className="landing-data-stat"><History size={22} /><strong>{matches.length}</strong><span>match records</span></div>
            <div className="landing-data-stat"><Target size={22} /><strong>{match?.lastBallSeq ?? 0}</strong><span>saved deliveries in selected match</span></div>
            <div className="landing-data-stat"><Activity size={22} /><strong>{match?.status || '—'}</strong><span>selected match status</span></div>
          </div>
        </div>
      </section>

      <footer className="footer">
        <Logo />
        <p>© 2026 Krikbuzz Live. Built for the love of cricket.</p>
        <div><a href="#matches">Matches</a><a href="#experience">Features</a><Link to="/history">History</Link></div>
      </footer>
    </main>
  )
}
