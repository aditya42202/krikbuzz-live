import { useEffect, useState } from 'react'
import {
  Activity, ArrowDown, ArrowRight, BarChart3, CalendarClock, ChevronRight,
  Clock3, History, House, Menu, Moon, Radio, Search, Sparkles, Sun,
  MapPin, ShieldCheck, Target, Trophy, Users, X, Zap,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import cricketBatter from './assets/cricket-batter.svg'
import { matchService } from './services/matchService.js'
import useAuth from './hooks/useAuth.js'
import './App.css'
import './cinematic.css'

const COPYRIGHT_YEAR = new Date().getFullYear()

function Logo() {
  return (
    <Link className="logo" to="/" aria-label="Krikbuzz Live home">
      <span className="logo-mark" aria-hidden="true"><span /></span>
      <span>Krikbuzz <b>Live</b></span>
    </Link>
  )
}

function formatScheduledTime(match) {
  const date = match.scheduledAt || match.startTime || match.startsAt
  if (!date) return 'Schedule not announced'
  const value = new Date(date)
  if (Number.isNaN(value.getTime())) return 'Schedule not announced'
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(value)
}

function TeamMark({ name, tone = 'emerald' }) {
  const initials = name?.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || '—'
  return <span className={`team-mark ${tone}`} aria-label={`${name || 'Team'} identifier`}>{initials}</span>
}

function MatchCard({ match, compact = false }) {
  const isLive = match.status === 'live'
  const isUpcoming = match.status === 'upcoming'
  const score = isUpcoming ? '—' : `${match.totalRuns ?? 0}/${match.totalWickets ?? 0}`
  const scoreCaption = isUpcoming ? formatScheduledTime(match) : `${match.overs || '0.0'} overs`

  return (
    <article className={`cinema-match-card${compact ? ' compact' : ''}`}>
      <div className="cinema-match-card-top">
        <span className={`match-pill ${match.status}`}>
          {isLive && <i aria-hidden="true" />}
          {match.status}
        </span>
        <span className="match-format-label">{match.format || 'MATCH CENTRE'}</span>
      </div>
      <h3>{match.title || `${match.teamA} vs ${match.teamB}`}</h3>
      <div className="cinema-score-line">
        <div className="cinema-team">
          <TeamMark name={match.battingTeam || match.teamA} />
          <span>{match.battingTeam || match.teamA || 'Team TBC'}</span>
        </div>
        <div className="cinema-score">
          <strong>{score}</strong>
          <small>{scoreCaption}</small>
        </div>
        <div className="cinema-team right">
          <span>{match.bowlingTeam || match.teamB || 'Team TBC'}</span>
          <TeamMark name={match.bowlingTeam || match.teamB} tone="cyan" />
        </div>
      </div>
      <div className="cinema-match-meta">
        <span><MapPin size={14} aria-hidden="true" />{match.venue || 'Venue to be announced'}</span>
        {isUpcoming && <span><CalendarClock size={14} />{formatScheduledTime(match)}</span>}
        {!isUpcoming && <span><Activity size={14} />Innings {match.currentInnings || 1}</span>}
      </div>
      <Link className="match-card-link" to={`/matches/${encodeURIComponent(match.matchId)}/scorecard`}>
        View details <ArrowRight size={15} />
      </Link>
    </article>
  )
}

function EmptyMatches({ title, children }) {
  return (
    <div className="cinema-empty-state">
      <span><Radio size={20} /></span>
      <strong>{title}</strong>
      <p>{children}</p>
    </div>
  )
}

function MatchdayPanelHeading({ icon: Icon, title, to, action = 'View all' }) {
  return (
    <div className="matchday-panel-heading">
      <h2><Icon size={16} aria-hidden="true" />{title}</h2>
      <Link to={to}>{action}<ArrowRight size={14} aria-hidden="true" /></Link>
    </div>
  )
}

function UpcomingFixture({ match }) {
  const teamA = match.teamA || 'Team TBC'
  const teamB = match.teamB || 'Team TBC'

  return (
    <article className="upcoming-fixture-row">
      <div className="fixture-teams">
        <div><TeamMark name={teamA} /><strong>{teamA}</strong></div>
        <span className="fixture-vs">vs</span>
        <div><TeamMark name={teamB} tone="cyan" /><strong>{teamB}</strong></div>
      </div>
      <div className="fixture-row-footer">
        <span><CalendarClock size={12} aria-hidden="true" />{formatScheduledTime(match)}</span>
        <Link to={`/matches/${encodeURIComponent(match.matchId)}/scorecard`}>View match <ArrowRight size={13} /></Link>
      </div>
    </article>
  )
}

function LiveMatchPreview({ match }) {
  const battingTeam = match.battingTeam || match.teamA || 'Team TBC'
  const bowlingTeam = match.bowlingTeam || match.teamB || 'Team TBC'

  return (
    <article className="panel-live-match">
      <div className="panel-live-match-title">
        <span className="match-pill live"><i aria-hidden="true" />LIVE</span>
        <strong>{match.title || `${match.teamA} vs ${match.teamB}`}</strong>
      </div>
      <div className="panel-live-score">
        <div className="panel-live-team">
          <TeamMark name={battingTeam} />
          <span><strong>{battingTeam}</strong><small>{match.overs || '0.0'} overs</small></span>
        </div>
        <strong className="panel-score-value">{match.totalRuns ?? 0}/{match.totalWickets ?? 0}</strong>
        <div className="panel-live-team right">
          <span><strong>{bowlingTeam}</strong><small>Bowling</small></span>
          <TeamMark name={bowlingTeam} tone="cyan" />
        </div>
      </div>
      <div className="panel-live-facts">
        <span><Activity size={13} />Run rate <strong>{Number(match.runRate || 0).toFixed(2)}</strong></span>
        <span><BarChart3 size={13} />Innings <strong>{match.currentInnings || 1}</strong></span>
        <span><Zap size={13} />Saved balls <strong>{match.lastBallSeq ?? '—'}</strong></span>
      </div>
      <Link className="panel-match-link" to={`/matches/${encodeURIComponent(match.matchId)}/scorecard`}>
        Open scorecard <ArrowRight size={14} />
      </Link>
    </article>
  )
}

export function Landing({ onOpenDashboard, onJoin }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [matches, setMatches] = useState([])
  const [completedMatches, setCompletedMatches] = useState([])
  const [recentBalls, setRecentBalls] = useState([])
  const [loadingMatches, setLoadingMatches] = useState(true)
  const [matchError, setMatchError] = useState('')
  const [historyError, setHistoryError] = useState('')
  const [mobileNav, setMobileNav] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [theme, setTheme] = useState(() => localStorage.getItem('krikbuzz-theme') || 'dark')
  const [reloadMatches, setReloadMatches] = useState(0)

  const liveMatches = matches.filter(match => match.status === 'live')
  const upcomingMatches = matches.filter(match => match.status === 'upcoming')
  const featuredMatch = liveMatches[0] || upcomingMatches[0] || matches[0] || completedMatches[0]?.match || null
  const latestCompleted = completedMatches.slice(0, 3)

  useEffect(() => {
    localStorage.setItem('krikbuzz-theme', theme)
    document.documentElement.dataset.theme = theme
  }, [theme])

  useEffect(() => {
    let active = true
    const controller = new AbortController()

    async function loadLandingData() {
      setLoadingMatches(true)
      const [matchResult, historyResult] = await Promise.allSettled([
        matchService.list({ signal: controller.signal }),
        matchService.history({ signal: controller.signal }),
      ])
      if (!active) return

      if (matchResult.status === 'rejected') {
        if (matchResult.reason.code !== 'ERR_CANCELED') {
          setMatchError(matchResult.reason.response?.data?.message || 'Match data is temporarily unavailable.')
        }
        setLoadingMatches(false)
        return
      }

      const available = matchResult.value
      setMatches(available)
      setMatchError('')
      if (historyResult.status === 'fulfilled') {
        setCompletedMatches(historyResult.value)
        setHistoryError('')
      } else if (historyResult.reason.code !== 'ERR_CANCELED') {
        setHistoryError(historyResult.reason.response?.data?.message || 'Match history is temporarily unavailable.')
      }

      const selected = available.find(match => match.status === 'live') || available[0]
      if (selected) {
        try {
          const balls = await matchService.balls(
            selected.matchId,
            Math.max(0, Number(selected.lastBallSeq || 0) - 5),
            { signal: controller.signal },
          )
          if (active) setRecentBalls(balls.slice(-6))
        } catch (error) {
          if (active && error.code !== 'ERR_CANCELED') {
            setMatchError(error.response?.data?.message || 'Recent deliveries are temporarily unavailable.')
          }
        }
      } else {
        setRecentBalls([])
      }
      if (active) setLoadingMatches(false)
    }

    void loadLandingData()
    return () => {
      active = false
      controller.abort()
    }
  }, [reloadMatches])

  const goToLogin = () => {
    if (user) navigate('/dashboard')
    else if (onOpenDashboard) onOpenDashboard()
    else navigate('/login')
  }

  const goToJoin = () => {
    if (user) navigate('/dashboard')
    else if (onJoin) onJoin()
    else navigate('/signup')
  }

  const handleSearch = event => {
    event.preventDefault()
    const query = searchTerm.trim()
    if (!query) return
    setSearchOpen(false)
    setMobileNav(false)
    navigate(`/matches?q=${encodeURIComponent(query)}`)
  }

  const handleLogout = async () => {
    await logout()
    navigate('/', { replace: true })
  }

  return (
    <main className="landing cinema-landing">
      <header className="cinema-header">
        <nav className="cinema-nav" aria-label="Primary navigation">
          <Logo />
          <button
            className="mobile-nav-toggle"
            type="button"
            aria-label={mobileNav ? 'Close navigation' : 'Open navigation'}
            aria-expanded={mobileNav}
            aria-controls="primary-navigation"
            onClick={() => setMobileNav(open => !open)}
          >
            {mobileNav ? <X size={20} /> : <Menu size={20} />}
          </button>
          <div className={`cinema-nav-content${mobileNav ? ' is-open' : ''}`} id="primary-navigation">
            <div className="cinema-nav-links">
              <a className="active" href="#home" aria-current="page" onClick={() => setMobileNav(false)}><House size={14} />Home</a>
              <a href="#live-matches" onClick={() => setMobileNav(false)}><Radio size={14} />Live Matches</a>
              <a href="#upcoming-matches" onClick={() => setMobileNav(false)}><CalendarClock size={14} />Upcoming Matches</a>
              <a href="#match-insights" onClick={() => setMobileNav(false)}><BarChart3 size={14} />Match Insights</a>
              <Link to="/history" onClick={() => setMobileNav(false)}><History size={14} />Match History</Link>
            </div>
            <div className="cinema-nav-actions">
              {searchOpen ? (
                <form className="nav-search-form" role="search" onSubmit={handleSearch}>
                  <label className="sr-only" htmlFor="landing-search">Search matches</label>
                  <input
                    autoFocus
                    id="landing-search"
                    type="search"
                    placeholder="Search matches or teams"
                    value={searchTerm}
                    onChange={event => setSearchTerm(event.target.value)}
                  />
                  <button type="submit" aria-label="Submit match search"><ArrowRight size={17} /></button>
                </form>
              ) : (
                <button className="nav-icon-button" type="button" aria-label="Search matches" onClick={() => setSearchOpen(true)}>
                  <Search size={18} />
                </button>
              )}
              <button
                className="nav-icon-button theme-toggle"
                type="button"
                aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
                onClick={() => setTheme(value => value === 'dark' ? 'light' : 'dark')}
              >
                <span className={`theme-switch-track ${theme}`} aria-hidden="true">
                  <Sun size={13} /><Moon size={13} />
                </span>
              </button>
              {user ? (
                <div className="authenticated-nav">
                  <span className="nav-greeting">Hi, {user.name?.split(' ')[0] || 'Fan'}</span>
                  <Link className="nav-login-button" to="/dashboard">Dashboard</Link>
                  <button className="nav-logout-button" type="button" onClick={handleLogout}>Log out</button>
                </div>
              ) : (
                <>
                  <button className="nav-login-button" type="button" onClick={goToLogin}>Log in</button>
                  <button className="nav-join-button" type="button" onClick={goToJoin}>Join Krikbuzz <ArrowRight size={15} /></button>
                </>
              )}
            </div>
          </div>
        </nav>
      </header>

      <section className="cinema-hero" id="home">
        <div className="hero-light-orbit orbit-one" aria-hidden="true" />
        <div className="hero-light-orbit orbit-two" aria-hidden="true" />
        <div className="hero-player-wrap" aria-hidden="true">
          <img className="hero-player" src={cricketBatter} alt="" fetchPriority="high" />
          <span className="player-ground-light" />
        </div>
        <div className="hero-reference-actions" aria-label="Hero actions">
          <a className="hero-reference-primary" href="#live-matches">
            <span aria-hidden="true"><ArrowRight size={20} /></span>
            Explore Matches
          </a>
          <Link className="hero-reference-secondary" to="/analytics">
            <span aria-hidden="true"><BarChart3 size={21} /></span>
            View Live Analytics
          </Link>
        </div>

        <div className="cinema-hero-inner">
          <div className="cinema-hero-copy">
            <div className="hero-live-badge"><Radio size={13} /><span /> Live cricket experience</div>
            <h1>Every ball.<em>Every beat.</em></h1>
            <p>Follow live matches, verified scorecards and every turning point from the first ball to the final cheer.</p>
            <div className="hero-data-note" aria-label="Platform highlights">
              <span><Activity size={13} /> Real-time match updates</span>
              <span><ShieldCheck size={13} /> Persisted match data</span>
            </div>
          </div>

          <div className="hero-match-preview">
            {featuredMatch ? (
              <>
                <div className="preview-card-heading">
                  <span className={`match-pill ${featuredMatch.status}`}>
                    {featuredMatch.status === 'live' && <i aria-hidden="true" />}
                    {featuredMatch.status}
                  </span>
                  <span className="preview-format">{featuredMatch.format || 'MATCH CENTRE'}</span>
                </div>
                <div className="preview-match-title">{featuredMatch.title || `${featuredMatch.teamA} vs ${featuredMatch.teamB}`}</div>
                <div className="preview-scoreboard">
                  <div className="preview-side">
                    <TeamMark name={featuredMatch.battingTeam || featuredMatch.teamA} />
                    <span>{featuredMatch.battingTeam || featuredMatch.teamA}</span>
                  </div>
                  <div className="preview-score-value">
                    <strong>{featuredMatch.status === 'upcoming' ? '—' : `${featuredMatch.totalRuns ?? 0}/${featuredMatch.totalWickets ?? 0}`}</strong>
                    <span>{featuredMatch.status === 'upcoming' ? formatScheduledTime(featuredMatch) : `${featuredMatch.overs || '0.0'} overs`}</span>
                  </div>
                  <div className="preview-side right">
                    <span>{featuredMatch.bowlingTeam || featuredMatch.teamB}</span>
                    <TeamMark name={featuredMatch.bowlingTeam || featuredMatch.teamB} tone="cyan" />
                  </div>
                </div>
                <div className="preview-venue"><Target size={14} />{featuredMatch.venue || 'Venue to be announced'}</div>
                <div className="preview-ball-strip" aria-label="Recent persisted deliveries">
                  {recentBalls.length
                    ? recentBalls.map(ball => <span className={ball.wicket ? 'wicket' : ''} key={ball.seq}>{ball.wicket ? 'W' : ball.runs ?? ball.totalRuns ?? 0}</span>)
                    : <small>{loadingMatches ? 'Loading persisted deliveries…' : 'Ball feed appears when deliveries are saved'}</small>}
                </div>
                <Link className="preview-details-link" to={`/matches/${encodeURIComponent(featuredMatch.matchId)}/scorecard`}>
                  View Match Details <ChevronRight size={16} />
                </Link>
              </>
            ) : (
              <EmptyMatches
                title={loadingMatches ? 'Loading match centre' : 'No match available'}
              >
                {loadingMatches ? 'Checking persisted fixtures.' : 'Match details will appear here when the backend has a fixture.'}
              </EmptyMatches>
            )}
          </div>
        </div>

        <a className="hero-scroll-cue" href="#platform-stats" aria-label="Scroll to match features"><ArrowDown size={16} /></a>
      </section>

      <section className="platform-stats" id="platform-stats" aria-label="Krikbuzz Live platform">
        <article className="platform-stat-card">
          <span className="stat-icon"><Radio size={20} /></span>
          <div><strong>Live Matches</strong><span>Follow every match live</span></div>
          <small>{loadingMatches ? 'Loading match feed…' : `${liveMatches.length} currently live`}</small>
        </article>
        <article className="platform-stat-card">
          <span className="stat-icon cyan"><Users size={20} /></span>
          <div><strong>Active Fans</strong><span>Be part of cricket community</span></div>
          <small>No audience estimate is available</small>
        </article>
        <article className="platform-stat-card">
          <span className="stat-icon"><History size={20} /></span>
          <div><strong>Match History</strong><span>Explore past matches</span></div>
          <small>{historyError || `${completedMatches.length} completed ${completedMatches.length === 1 ? 'match' : 'matches'}`}</small>
        </article>
        <article className="platform-stat-card">
          <span className="stat-icon cyan"><Zap size={20} /></span>
          <div><strong>Real-time Updates</strong><span>Get instant updates</span></div>
          <small>Persisted ball events</small>
        </article>
      </section>

      <div className="matchday-panels">
        <section className="matchday-panel live-section" id="live-matches">
          <MatchdayPanelHeading icon={Activity} title="Live Match Centre" to="/matches" action="View all" />
          {matchError && <div className="cinema-error" role="alert">{matchError}<button type="button" onClick={() => setReloadMatches(value => value + 1)}>Retry</button></div>}
          {loadingMatches ? <div className="cinema-loading" role="status">Loading live match data…</div> : liveMatches.length ? (
            <div className="panel-match-list">
              {liveMatches.slice(0, 1).map(match => <LiveMatchPreview key={match.matchId} match={match} />)}
            </div>
          ) : (
            <EmptyMatches title="No live matches right now">
              The match centre will show a score when one is available from the backend.
            </EmptyMatches>
          )}
        </section>

        <section className="matchday-panel upcoming-section" id="upcoming-matches">
          <MatchdayPanelHeading icon={CalendarClock} title="Upcoming Matches" to="/matches" action="View all" />
          {loadingMatches ? <div className="cinema-loading" role="status">Loading fixtures…</div> : upcomingMatches.length ? (
            <div className="upcoming-fixture-list">
              {upcomingMatches.slice(0, 2).map(match => <UpcomingFixture key={match.matchId} match={match} />)}
            </div>
          ) : (
            <EmptyMatches title="No upcoming fixtures">
              We show scheduled times only when the backend provides them.
            </EmptyMatches>
          )}
        </section>

        <section className="matchday-panel insights-board" id="match-insights">
          <MatchdayPanelHeading icon={BarChart3} title="Match Insights" to="/analytics" action="View analytics" />
          {featuredMatch ? (
            <>
              <div className="insight-board-content">
                <div className="insight-run-chart" role="img" aria-label="Recent persisted ball runs">
                  {recentBalls.length ? recentBalls.slice(-8).map(ball => {
                    const runs = Number(ball.runs ?? ball.totalRuns ?? 0)
                    return <span key={ball.seq} title={`Ball ${ball.seq}: ${runs} runs${ball.wicket ? ', wicket' : ''}`} className={ball.wicket ? 'wicket' : ''} style={{ height: `${Math.min(50, Math.max(8, runs * 6))}px` }} />
                  }) : <span className="insight-chart-empty">No recent ball data</span>}
                </div>
                <ul className="insight-facts">
                  <li><Activity size={14} /><span>Run rate</span><strong>{featuredMatch.status === 'upcoming' ? '—' : Number(featuredMatch.runRate || 0).toFixed(2)}</strong></li>
                  <li><BarChart3 size={14} /><span>Innings</span><strong>{featuredMatch.status === 'upcoming' ? '—' : featuredMatch.currentInnings || 1}</strong></li>
                  <li><Zap size={14} /><span>Saved balls</span><strong>{featuredMatch.lastBallSeq ?? '—'}</strong></li>
                </ul>
              </div>
              <p className="insight-last-ball"><Sparkles size={14} />{recentBalls[recentBalls.length - 1]?.commentary || 'Persisted delivery commentary will appear here.'}</p>
            </>
          ) : (
            <EmptyMatches title="Insights need a match record">
              Score and innings details will appear when match data is available.
            </EmptyMatches>
          )}
        </section>
      </div>

      <details className="landing-more-details">
        <summary>More from Krikbuzz</summary>
        <div className="landing-more-content">
          <section className="cinema-section platform-section" id="platform-features">
            <div className="cinema-section-heading">
              <div><span className="section-eyebrow"><Sparkles size={13} /> BUILT FOR THE GAME</span><h2>More than a <em>score.</em></h2></div>
            </div>
            <div className="platform-feature-grid">
              <article className="platform-feature-card"><span><Zap size={21} /></span><h3>Ball-by-ball, live</h3><p>Persisted delivery events stream to match watchers with reconnect replay.</p></article>
              <article className="platform-feature-card"><span><BarChart3 size={21} /></span><h3>Complete scorecards</h3><p>Follow innings totals and player figures calculated from saved deliveries.</p></article>
              <article className="platform-feature-card"><span><History size={21} /></span><h3>Match history</h3><p>Return to completed matches and the records that tell their story.</p></article>
              <article className="platform-feature-card"><span><Trophy size={21} /></span><h3>Player statistics</h3><p>Review batter, bowler and innings details where match records provide them.</p></article>
            </div>
          </section>

          <section className="history-showcase">
            <div className="cinema-section-heading">
              <div><span className="section-eyebrow"><Clock3 size={13} /> THE ARCHIVE</span><h2>Great matches <em>stay with you.</em></h2></div>
              <Link className="section-link" to="/history">Full history <ArrowRight size={16} /></Link>
            </div>
            {historyError && <div className="cinema-error" role="alert">{historyError}</div>}
            {latestCompleted.length ? (
              <div className="cinema-match-grid">
                {latestCompleted.map(entry => <MatchCard key={entry.match.matchId} match={entry.match} compact />)}
              </div>
            ) : (
              <EmptyMatches title={historyError ? 'History is unavailable' : 'No completed matches yet'}>
                {historyError || 'Completed match records will be collected here.'}
              </EmptyMatches>
            )}
          </section>

          <section className="join-community" id="community">
            <div className="join-glow" aria-hidden="true" />
            <span className="section-eyebrow"><Users size={14} /> FOR THE LOVE OF CRICKET</span>
            <h2>Be part of every <em>moment.</em></h2>
            <p>Join Krikbuzz Live and stay close to the match, from first ball to final result.</p>
            <button className="hero-primary-cta" type="button" onClick={goToJoin}>
              {user ? 'Go to your dashboard' : 'Create your fan account'} <ArrowRight size={17} />
            </button>
          </section>
        </div>
      </details>

      <footer className="cinema-footer">
        <div className="footer-brand"><Logo /><p>Live cricket, grounded in every saved delivery.</p></div>
        <nav aria-label="Footer navigation">
          <a href="#live-matches">Live matches</a>
          <a href="#upcoming-matches">Upcoming</a>
          <a href="#match-insights">Insights</a>
          <Link to="/history">Match history</Link>
          {!user && <Link to="/login">Log in</Link>}
        </nav>
        <div className="footer-bottom">
          <span>© {COPYRIGHT_YEAR} Krikbuzz Live</span>
          <span>Cricket is more than a game.</span>
        </div>
      </footer>
    </main>
  )
}

export default Landing
