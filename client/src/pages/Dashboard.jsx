import { useEffect, useRef, useState } from 'react'
import { Activity, ArrowRight, Bell, ChevronLeft, ChevronRight, Clock3, Crown, LayoutDashboard, LogOut, MapPin, Menu, Moon, Radio, Search, Settings, Sun, Target, TrendingUp, Trophy, Users, X, Zap } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import useAuth from '../hooks/useAuth.js'
import useMatchWebSocket, { MATCH_CONNECTION_STATES } from '../hooks/useMatchWebSocket.js'
import { matchService } from '../services/matchService.js'
import MatchDayFour from '../components/layout/MatchDayFour.jsx'

const navItems = [['Dashboard', LayoutDashboard]]

const REFRESH_INTERVAL_MS = 30000
const BALL_FEED_SIZE = 12

function BallFeed({ balls }) {
  if (!balls.length) {
    return (
      <div className="match-empty-state">
        <Radio size={20} />
        <strong>Waiting for the first delivery</strong>
        <p>Persisted ball-by-ball updates will appear here.</p>
      </div>
    )
  }

  return (
    <ol className="ball-feed" aria-label="Recent deliveries">
      {[...balls].reverse().map(ball => {
        const extraLabel = {
          wide: 'Wd',
          'no-ball': 'Nb',
          bye: 'B',
          'leg-bye': 'Lb',
        }[ball.extraType]
        const label = ball.wicket
          ? 'W'
          : extraLabel
            ? `${extraLabel}${ball.extras}`
            : ball.totalRuns
        const kind = ball.wicket ? 'wicket' : ball.extraType ? 'extra' : ball.runs === 6 ? 'six' : ball.runs === 4 ? 'four' : ball.totalRuns === 0 ? 'dot' : 'regular'
        const accessibleLabel = ball.wicket
          ? 'Wicket'
          : ball.extraType
            ? `${ball.extraType} extra`
            : `${ball.totalRuns} ${ball.totalRuns === 1 ? 'run' : 'runs'}`
        return (
          <li className={`ball-feed-item${ball.seq === balls[balls.length - 1].seq ? ' latest' : ''}`} key={ball.seq}>
            <span className="ball-over">{ball.overNumber}.{ball.ballNumber}</span>
            <span className={`ball-result ${kind}`} aria-label={accessibleLabel}>{label}</span>
            <span className="ball-description">
              <span>{ball.commentary || `${ball.batsman} - ${ball.totalRuns} runs`}</span>
              <small>Innings {ball.innings}{ball.extraType ? ` · ${ball.extraType}` : ''}</small>
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function ScoreSkeleton() {
  return (
    <div className="match-skeleton" role="status" aria-label="Loading match data">
      <span /><span /><span /><span />
    </div>
  )
}

async function loadProcessedBalls(matchId, since, through, requestConfig) {
  const recent = []
  let cursor = since
  while (cursor < through) {
    const page = await matchService.balls(matchId, cursor, requestConfig, 500)
    const processed = page.filter(ball => ball.seq <= through)
    for (const ball of processed) {
      if (ball.seq !== cursor + 1) throw new Error('Persisted match feed contains a sequence gap')
      cursor = ball.seq
      recent.push(ball)
      if (recent.length > BALL_FEED_SIZE) recent.shift()
    }
    if (!processed.length || (page.length < 500 && cursor < through)) {
      throw new Error('Persisted match feed ended before the scoreboard sequence')
    }
  }
  return { balls: recent, sequence: cursor }
}

export default function Dashboard() {
  const { user, logout } = useAuth()
  const [active, setActive] = useState('Dashboard')
  const [mobileNav, setMobileNav] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem('krikbuzz-sidebar-collapsed') === 'true')
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [matches, setMatches] = useState([])
  const [resumeSequence, setResumeSequence] = useState(0)
  const [toastMessage, setToastMessage] = useState('')
  const [scoreChanged, setScoreChanged] = useState(false)
  const [match, setMatch] = useState(null)
  const [balls, setBalls] = useState([])
  const [playerStatistics, setPlayerStatistics] = useState(null)
  const [scorecard, setScorecard] = useState(null)
  const [overs, setOvers] = useState([])
  const [timeline, setTimeline] = useState([])
  const [theme, setTheme] = useState(() => localStorage.getItem('krikbuzz-theme') || 'dark')
  const [matchLoading, setMatchLoading] = useState(true)
  const [matchError, setMatchError] = useState('')
  const notificationMenuRef = useRef(null)
  const userMenuRef = useRef(null)
  const searchMenuRef = useRef(null)
  const searchInputRef = useRef(null)
  const matchIdRef = useRef(null)
  const lastSeqRef = useRef(0)
  const scoreRef = useRef(null)
  const previousInningsRef = useRef(null)
  const toastTimerRef = useRef(null)
  const scoreTimerRef = useRef(null)
  const navigate = useNavigate()
  const initials = user?.name?.split(' ').map(part => part[0]).join('').slice(0, 2).toUpperCase() || 'FAN'

  const handleBall = ball => {
    if (matchIdRef.current !== ball.matchId || ball.seq <= lastSeqRef.current) return
    lastSeqRef.current = ball.seq
    setResumeSequence(ball.seq)
    const sameInnings = previousInningsRef.current === ball.innings
    previousInningsRef.current = ball.innings
    setBalls(previous => {
      const known = new Map(previous.map(item => [item.seq, item]))
      known.set(ball.seq, ball)
      return [...known.values()].sort((a, b) => a.seq - b.seq).slice(-BALL_FEED_SIZE)
    })
    setMatch(previous => {
      if (!previous || previous.matchId !== ball.matchId) return previous
      const sameInnings = previous.currentInnings === ball.innings
      const priorRuns = sameInnings ? previous.totalRuns : 0
      const priorWickets = sameInnings ? previous.totalWickets : 0
      const legalBalls = ball.overNumber * 6 + ball.ballNumber
      const totalRuns = priorRuns + ball.totalRuns
      return {
        ...previous,
        currentInnings: ball.innings,
        battingTeam: sameInnings ? previous.battingTeam : previous.bowlingTeam,
        bowlingTeam: sameInnings ? previous.bowlingTeam : previous.battingTeam,
        totalRuns,
        totalWickets: priorWickets + Number(ball.wicket),
        legalBalls,
        currentOver: Math.floor(legalBalls / 6),
        currentBall: legalBalls % 6,
        overs: `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`,
        runRate: legalBalls ? Number((totalRuns * 6 / legalBalls).toFixed(2)) : 0,
        lastBallSeq: ball.seq,
      }
    })
    setScorecard(previous => {
      if (!previous) return previous
      const latestScorecardSequence = Math.max(0, ...previous.innings.flatMap(innings => (
        innings.overs?.flatMap(over => over.deliveries.map(delivery => delivery.seq)) || []
      )))
      if (ball.seq <= latestScorecardSequence) return previous
      return {
        ...previous,
        innings: previous.innings.map(innings => {
          if (innings.inningsNumber !== ball.innings) return innings
          const legalBalls = ball.overNumber * 6 + ball.ballNumber
          return {
            ...innings,
            totals: {
              ...innings.totals,
              runs: (sameInnings ? innings.totals.runs : 0) + ball.totalRuns,
              wickets: (sameInnings ? innings.totals.wickets : 0) + Number(ball.wicket),
              extras: (sameInnings ? innings.totals.extras : 0) + ball.totalRuns - ball.runs,
              legalBalls,
              overs: `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`,
            },
          }
        }),
      }
    })
    setOvers(previous => {
      const current = previous.find(item => item.innings === ball.innings && item.overNumber === ball.overNumber)
      if (current?.deliveries.some(delivery => delivery.seq === ball.seq)) return previous
      const next = {
        innings: ball.innings,
        overNumber: ball.overNumber,
        runs: (current?.runs || 0) + ball.totalRuns,
        wickets: (current?.wickets || 0) + Number(ball.wicket),
        extras: (current?.extras || 0) + ball.totalRuns - ball.runs,
        deliveries: [
          ...(current?.deliveries || []),
          { seq: ball.seq, ballNumber: ball.ballNumber, outcome: ball.commentary },
        ],
      }
      return current
        ? previous.map(item => item === current ? next : item)
        : [...previous, next]
    })
    setTimeline(previous => previous.some(event => event.seq === ball.seq)
      ? previous
      : [...previous, { type: 'delivery', description: ball.commentary, seq: ball.seq }].slice(-100))
    setToastMessage(ball.commentary || `Delivery ${ball.overNumber}.${ball.ballNumber} updated`)
    window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToastMessage(''), 3500)
  }

  const { connectionState } = useMatchWebSocket(match?.matchId, handleBall, resumeSequence)

  useEffect(() => {
    localStorage.setItem('krikbuzz-theme', theme)
    document.documentElement.dataset.theme = theme
  }, [theme])

  useEffect(() => {
    localStorage.setItem('krikbuzz-sidebar-collapsed', String(sidebarCollapsed))
  }, [sidebarCollapsed])

  useEffect(() => {
    if (!notificationsOpen && !userMenuOpen && !searchOpen) return

    const closeOnOutsideClick = event => {
      if (!notificationMenuRef.current?.contains(event.target)) setNotificationsOpen(false)
      if (!userMenuRef.current?.contains(event.target)) setUserMenuOpen(false)
      if (!searchMenuRef.current?.contains(event.target)) setSearchOpen(false)
    }
    const closeOnEscape = event => {
      if (event.key === 'Escape') setNotificationsOpen(false)
      if (event.key === 'Escape') setUserMenuOpen(false)
      if (event.key === 'Escape') setSearchOpen(false)
    }

    document.addEventListener('pointerdown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [notificationsOpen, userMenuOpen, searchOpen])

  useEffect(() => {
    const handleShortcut = event => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        searchInputRef.current?.focus()
        setSearchOpen(true)
      }
    }
    document.addEventListener('keydown', handleShortcut)
    return () => document.removeEventListener('keydown', handleShortcut)
  }, [])

  useEffect(() => {
    let activeRequest = true
    let timeout
    let controller

    const refreshMatch = async () => {
      controller = new AbortController()
      try {
        const requestConfig = { signal: controller.signal }
        const matches = await matchService.list(requestConfig)
        const selected = matches.find(item => item.status === 'live') || matches[0] || null
        if (!activeRequest) return

        setMatches(matches)
        if (!selected) {
          matchIdRef.current = null
          lastSeqRef.current = 0
          setResumeSequence(0)
          previousInningsRef.current = null
          setMatch(null)
          setBalls([])
          setPlayerStatistics(null)
          setScorecard(null)
          setOvers([])
          setTimeline([])
          setMatchError('')
          return
        }

        const isNewMatch = matchIdRef.current !== selected.matchId
        const previousSeq = isNewMatch ? null : lastSeqRef.current
        const since = isNewMatch
          ? Math.max(0, Number(selected.lastBallSeq || 0) - BALL_FEED_SIZE)
          : lastSeqRef.current
        if (!isNewMatch && selected.lastBallSeq < lastSeqRef.current) return
        if (isNewMatch) {
          matchIdRef.current = selected.matchId
          lastSeqRef.current = since
          setBalls([])
        }
        const [ballHistory, nextPlayerStatistics, nextScorecard, nextOvers, nextTimeline] = await Promise.all([
          loadProcessedBalls(selected.matchId, since, selected.lastBallSeq, requestConfig),
          matchService.players(selected.matchId, requestConfig),
          matchService.scorecard(selected.matchId, requestConfig),
          matchService.overs(selected.matchId, requestConfig),
          matchService.timeline(selected.matchId, requestConfig),
        ])
        if (!activeRequest) return

        const { balls: recentBalls, sequence: nextSeq } = ballHistory
        if (!isNewMatch && nextSeq < lastSeqRef.current) return
        matchIdRef.current = selected.matchId
        lastSeqRef.current = nextSeq
        setResumeSequence(nextSeq)
        previousInningsRef.current = selected.currentInnings
        setMatch(current => (
          current?.matchId === selected.matchId && selected.lastBallSeq < current.lastBallSeq
            ? current
            : selected
        ))
        setBalls(previous => {
          const known = new Map((isNewMatch ? [] : previous).map(ball => [ball.seq, ball]))
          recentBalls.forEach(ball => known.set(ball.seq, ball))
          return [...known.values()].sort((a, b) => a.seq - b.seq).slice(-BALL_FEED_SIZE)
        })
        setPlayerStatistics(nextPlayerStatistics)
        setScorecard(nextScorecard)
        setOvers(nextOvers)
        setTimeline(nextTimeline)
        setMatchError('')
        const scoreKey = `${selected.matchId}:${selected.totalRuns}/${selected.totalWickets}`
        if (scoreRef.current && scoreRef.current.matchId === selected.matchId && scoreRef.current.value !== scoreKey) {
          setScoreChanged(true)
          window.clearTimeout(scoreTimerRef.current)
          scoreTimerRef.current = window.setTimeout(() => setScoreChanged(false), 900)
        }
        scoreRef.current = { matchId: selected.matchId, value: scoreKey }
        if (previousSeq !== null && nextSeq > previousSeq && recentBalls.length) {
          const latest = recentBalls[recentBalls.length - 1]
          setToastMessage(latest.commentary || `Delivery ${latest.overNumber}.${latest.ballNumber} updated`)
          window.clearTimeout(toastTimerRef.current)
          toastTimerRef.current = window.setTimeout(() => setToastMessage(''), 3500)
        }
      } catch (error) {
        if (activeRequest && error.code !== 'ERR_CANCELED') {
          setMatchError(error.response?.data?.message || 'Live match data is temporarily unavailable.')
        }
      } finally {
        if (activeRequest) {
          setMatchLoading(false)
          timeout = window.setTimeout(refreshMatch, REFRESH_INTERVAL_MS)
        }
      }
    }

    refreshMatch()
    return () => {
      activeRequest = false
      window.clearTimeout(timeout)
      window.clearTimeout(toastTimerRef.current)
      window.clearTimeout(scoreTimerRef.current)
      controller?.abort()
    }
  }, [])

  const signOut = async () => {
    await logout()
    setUserMenuOpen(false)
    navigate('/', { replace: true })
  }

  const searchResults = searchTerm.trim()
    ? matches.filter(item => `${item.title} ${item.teamA} ${item.teamB} ${item.venue}`.toLowerCase().includes(searchTerm.trim().toLowerCase())).slice(0, 5)
    : []
  const openSearchResults = query => {
    setSearchOpen(false)
    navigate(`/matches?q=${encodeURIComponent(query)}`)
  }

  const noMatches = !matchLoading && !match && !matchError
  const inningsLabel = match?.currentInnings === 1 ? '1st innings' : match?.currentInnings === 2 ? '2nd innings' : '—'
  const matchStatus = match?.status?.toUpperCase() || '—'

  const recentRuns = balls.slice(-8)
  const maximumBallRuns = Math.max(1, ...recentRuns.map(ball => ball.totalRuns))

  return (
    <main className={`dashboard${sidebarCollapsed ? ' sidebar-collapsed' : ''}`} data-theme={theme}>
      <aside className={`sidebar${mobileNav ? ' open' : ''}${sidebarCollapsed ? ' collapsed' : ''}`} id="primary-sidebar" aria-label="Primary sidebar">
        <div className="sidebar-head">
          <Link className="logo" to="/"><span className="logo-mark"><span /></span><span>Krikbuzz <b>Live</b></span></Link>
          <button className="sidebar-collapse" type="button" aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => setSidebarCollapsed(!sidebarCollapsed)}>
            {sidebarCollapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
          </button>
          <button className="sidebar-close" type="button" onClick={() => setMobileNav(false)} aria-label="Close menu"><X size={18} /></button>
        </div>
        <nav aria-label="Dashboard navigation">
          {navItems.map(([label, Icon]) => (
            <button className={active === label ? 'active' : ''} type="button" key={label} onClick={() => { setActive(label); setMobileNav(false) }}>
              <Icon size={19} /><span>{label}</span>
            </button>
          ))}
          <Link className={active === 'Live Matches' ? 'active' : ''} to="/matches" onClick={() => { setActive('Live Matches'); setMobileNav(false) }}><Radio size={19} /><span>Live Matches</span>{match?.status === 'live' && <b className="nav-count">1</b>}</Link>
          <Link className={active === 'Scorecard' ? 'active' : ''} to="/scorecard" onClick={() => { setActive('Scorecard'); setMobileNav(false) }}><Activity size={19} /><span>Scorecard</span></Link>
          <Link className={active === 'History' ? 'active' : ''} to="/history" onClick={() => { setActive('History'); setMobileNav(false) }}><Clock3 size={19} /><span>Match History</span></Link>
          <Link className={active === 'Profile' ? 'active' : ''} to="/profile" onClick={() => { setActive('Profile'); setMobileNav(false) }}><Settings size={19} /><span>Profile</span></Link>
          {user?.role === 'admin' && <Link className={active === 'Admin Panel' ? 'active' : ''} to="/admin" onClick={() => { setActive('Admin Panel'); setMobileNav(false) }}><Crown size={19} /><span>Admin Panel</span></Link>}
        </nav>
        <div className="sidebar-promo">
          <span className="sidebar-promo-trophy"><Trophy size={35} /></span>
          <strong>Cricket<br />Beyond Limits</strong>
          <small>Stay connected with Krikbuzz Live</small>
          <button type="button" onClick={() => navigate('/matches')}>Explore Matches <ArrowRight size={14} /></button>
        </div>
        <div className="sidebar-profile">
          <span className="profile-avatar">{initials}</span>
          <div><strong>{user?.name}</strong><small>{user?.role === 'admin' ? 'Administrator' : 'Fan account'}</small></div>
          <button type="button" onClick={signOut} aria-label="Log out"><LogOut size={17} /></button>
        </div>
      </aside>
      {mobileNav && <button className="sidebar-backdrop" type="button" aria-label="Close navigation" onClick={() => setMobileNav(false)} />}

      <section className="dashboard-main">
        <header className="dashboard-header">
          <button className="mobile-menu" type="button" aria-label="Open menu" aria-controls="primary-sidebar" aria-expanded={mobileNav} onClick={() => setMobileNav(true)}><Menu size={20} /></button>
          <div className="dashboard-search-wrap" ref={searchMenuRef}>
            <label className="dashboard-search">
              <Search size={18} />
              <input
                ref={searchInputRef}
                type="search"
                placeholder="Search matches, teams..."
                aria-label="Search matches and teams"
                aria-expanded={searchOpen}
                aria-controls={searchOpen && searchTerm.trim() ? 'match-search-results' : undefined}
                value={searchTerm}
                onFocus={() => setSearchOpen(true)}
                onChange={event => { setSearchTerm(event.target.value); setSearchOpen(true) }}
                onKeyDown={event => {
                  if (event.key === 'Enter' && searchTerm.trim()) openSearchResults(searchTerm.trim())
                }}
              />
              <kbd>Ctrl + K</kbd>
            </label>
            {searchOpen && searchTerm.trim() && (
              <div className="search-results" id="match-search-results" role="listbox" aria-label="Matching games">
                {searchResults.length ? searchResults.map(item => (
                  <button type="button" role="option" aria-selected="false" key={item.matchId} onClick={() => openSearchResults(item.title)}>
                    <span><strong>{item.title}</strong><small>{item.venue} - {item.status}</small></span>
                    <b>{item.totalRuns}/{item.totalWickets}</b>
                  </button>
                )) : <p>No matching backend records.</p>}
              </div>
            )}
          </div>
          <div className="header-actions">
            <button className="icon-button theme-toggle" type="button" aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <div className="notification-menu" ref={notificationMenuRef}>
              <button className="icon-button notification" type="button" aria-label="Notifications" aria-expanded={notificationsOpen} aria-controls="notifications-panel" onClick={() => setNotificationsOpen(!notificationsOpen)}>
                <Bell size={19} />
              </button>
              {notificationsOpen && (
                <section className="notification-panel" id="notifications-panel" aria-label="Notifications">
                  <div className="notification-panel-heading"><strong>Notifications</strong><span>Updates</span></div>
                  <div className="notification-empty">
                    <Bell size={18} /><strong>You&apos;re all caught up</strong>
                    <p>Live score alerts and match updates will appear here.</p>
                  </div>
                </section>
              )}
            </div>
            <div className="user-menu" ref={userMenuRef}>
              <button className="header-profile" type="button" aria-label="User menu" aria-expanded={userMenuOpen} aria-controls="user-menu-panel" onClick={() => setUserMenuOpen(!userMenuOpen)}>
                <span>{initials}</span><strong>{user?.name || 'Cricket fan'}</strong><ChevronRight size={15} />
              </button>
              {userMenuOpen && (
                <div className="user-menu-panel" id="user-menu-panel" role="menu">
                  <div className="user-menu-identity"><strong>{user?.name}</strong><small>{user?.email}</small></div>
                  <Link role="menuitem" to="/profile" onClick={() => setUserMenuOpen(false)}><Settings size={16} /> Profile</Link>
                  {user?.role === 'admin' && <Link role="menuitem" to="/admin" onClick={() => setUserMenuOpen(false)}><Crown size={16} /> Admin Panel</Link>}
                  <button role="menuitem" type="button" onClick={signOut}><LogOut size={16} /> Log out</button>
                </div>
              )}
            </div>
          </div>
        </header>
        {toastMessage && <div className="dashboard-toast" role="status" aria-live="polite"><Radio size={16} /><span>{toastMessage}</span><button type="button" aria-label="Dismiss update" onClick={() => { setToastMessage(''); window.clearTimeout(toastTimerRef.current) }}><X size={15} /></button></div>}

        <div className="dashboard-content">
          <section className="dashboard-hero">
            <div className="dashboard-hero-copy">
              <span className="dashboard-hero-kicker"><span /> THE MATCH, LIVE</span>
              <h1>Every Ball. Every Moment. <em>Live.</em></h1>
              <p>Stay connected to every delivery with<br className="desktop-break" /> live scores, player figures and innings history.</p>
              <div className="dashboard-hero-actions">
                <button type="button" className="primary-button" onClick={() => document.getElementById('match-centre-title')?.scrollIntoView({ behavior: 'smooth' })}>Explore Matches <ArrowRight size={16} /></button>
                <button type="button" className="hero-join-button" onClick={() => navigate('/profile')}>Join Krikbuzz</button>
              </div>
            </div>
            <span className="dashboard-hero-tagline">Cricket<br />Unites Us</span>
          </section>

          <div className="dashboard-grid">
            <section className="dash-card match-centre-card" aria-labelledby="match-centre-title">
              <div className="card-heading match-card-heading">
                <div>
                  <span className={`connection-indicator is-${connectionState.toLowerCase()}`} role="status" aria-live="polite">
                    <i />{connectionState === MATCH_CONNECTION_STATES.CONNECTED
                      ? 'LIVE'
                      : connectionState === MATCH_CONNECTION_STATES.CONNECTING
                        ? 'CONNECTING'
                        : connectionState === MATCH_CONNECTION_STATES.RECONNECTING
                          ? 'RECONNECTING'
                          : connectionState === MATCH_CONNECTION_STATES.ERROR
                            ? 'CONNECTION ERROR'
                            : 'DISCONNECTED'}
                  </span>
                  <b id="match-centre-title">{match?.title || 'Live Match Centre'}</b>
                </div>
                {match && <span className="match-venue"><MapPin size={15} />{match.venue}</span>}
                <span className={`match-status ${match?.status === 'live' ? 'is-live' : ''}`}>{matchStatus}</span>
              </div>
              {matchLoading && !match ? <ScoreSkeleton /> : match ? (
                <>
                  {matchError && <p className="match-inline-error" role="alert">{matchError} Showing the latest available score.</p>}
                  <div className={`live-scoreboard${scoreChanged ? ' score-highlight' : ''}`} aria-live="polite" aria-atomic="true">
                    <div className="live-team">
                      <span className="team-badge ind">{match.battingTeam?.slice(0, 3).toUpperCase()}</span>
                      <div><strong>{match.battingTeam}</strong><small>Batting</small></div>
                    </div>
                    <div className="live-score-main">
                      <strong>{match.totalRuns}<span>/{match.totalWickets}</span></strong>
                      <span>({match.overs} Overs)</span>
                    </div>
                    <div className="live-team bowling">
                      <div><strong>{match.bowlingTeam}</strong><small>{match.currentInnings === 1 ? 'Yet to bat' : 'Bowling'}</small></div>
                      <span className="team-badge aus">{match.bowlingTeam?.slice(0, 3).toUpperCase()}</span>
                    </div>
                  </div>
                  <div className="live-score-stats">
                    <div><TrendingUp size={23} /><span>Run Rate</span><strong>{Number(match.runRate || 0).toFixed(2)}</strong></div>
                    <div><Target size={23} /><span>Innings</span><strong>{inningsLabel}</strong></div>
                    <div><Target size={23} /><span>Target</span><strong>{playerStatistics?.target ?? '—'}</strong></div>
                    <div><TrendingUp size={23} /><span>Required Rate</span><strong>{playerStatistics?.requiredRunRate?.toFixed(2) ?? '—'}</strong></div>
                  </div>
                </>
              ) : noMatches ? (
                <div className="match-empty-state"><Radio size={22} /><strong>No matches available</strong><p>The match centre will update when the backend has a match to display.</p></div>
              ) : matchError ? (
                <div className="match-api-error" role="alert"><strong>Unable to load match data</strong><p>{matchError}</p><span>We&apos;ll retry automatically.</span></div>
              ) : <ScoreSkeleton />}
            </section>

            <section className="dash-card innings-info-card">
              <div className="card-heading"><div><Activity size={17} /><b>Match Information</b></div><span className={`match-status ${match?.status === 'live' ? 'is-live' : ''}`}>{match?.status === 'live' ? 'Live' : matchStatus}</span></div>
              {match ? (
                <dl className="match-information">
                  <div><dt><Clock3 size={14} />Current Innings</dt><dd>{inningsLabel}</dd></div>
                  <div><dt><span className="info-dot batting-dot" />Batting Team</dt><dd>{match.battingTeam}</dd></div>
                  <div><dt><span className="info-dot bowling-dot" />Bowling Team</dt><dd>{match.bowlingTeam}</dd></div>
                  <div><dt><span className="info-dot toss-dot" />Toss Winner</dt><dd>{match.tossWinner || '—'}</dd></div>
                  <div><dt><span className="info-dot toss-dot" />Toss Decision</dt><dd>{match.tossDecision || '—'}</dd></div>
                </dl>
              ) : <div className="match-empty-state compact"><strong>Match details will appear here.</strong></div>}
            </section>

            <section className="dash-card timeline-card live-feed-card">
              <div className="card-heading"><div><Zap size={19} /><b>Ball-by-Ball Feed</b></div><button className="feed-view-all" type="button" onClick={() => navigate('/matches')}>All matches <ArrowRight size={15} /></button></div>
              {matchLoading && !match ? <ScoreSkeleton /> : match ? <BallFeed balls={balls} /> : (
                <div className="match-empty-state compact"><Radio size={18} /><strong>Ball feed unavailable</strong><p>Select a match to view deliveries.</p></div>
              )}
            </section>

            <div className="dashboard-side-stack">
              <section className="dash-card partnership-card">
                <div className="card-heading"><div><Users size={18} /><b>Current Partnership</b></div></div>
                <div className="current-players">
                  {(playerStatistics?.batters || []).map((batter, index) => (
                    <div className="current-player" key={batter.name}>
                      <span className={`partner-avatar ${index ? 'second' : ''}`}>{batter.name.slice(0, 1).toUpperCase()}</span>
                      <span><strong>{batter.name}{index === 0 ? ' *' : ''}</strong><small>{batter.runs} ({batter.balls}) · SR {batter.strikeRate.toFixed(2)}</small></span>
                    </div>
                  ))}
                  <strong className="partnership-total">{playerStatistics?.partnershipRuns ?? '—'} runs <span>({playerStatistics?.partnershipBalls ?? '—'} balls)</span></strong>
                  <small className="current-bowler">
                    {playerStatistics?.currentBowler
                      ? `Bowling: ${playerStatistics.currentBowler} · ${playerStatistics.bowler.overs} overs, ${playerStatistics.bowler.maidens} maidens, ${playerStatistics.bowler.runs} runs, ${playerStatistics.bowler.wickets} wickets, Econ ${playerStatistics.bowler.economy.toFixed(2)}`
                      : 'Bowler figures appear after a delivery in the current over.'}
                  </small>
                </div>
              </section>
              <section className="dash-card run-rate-card">
                <div className="run-rate-heading"><span><TrendingUp size={15} /> Live Run Rate</span><i /></div>
                <div className="run-rate-content">
                  <strong>{match ? Number(match.runRate || 0).toFixed(2) : '—'}</strong>
                  <div className="run-rate-bars" aria-label="Recent runs per delivery">
                    {recentRuns.length ? recentRuns.map(ball => (
                      <span key={ball.seq} style={{ height: `${18 + (ball.totalRuns / maximumBallRuns) * 55}px` }} />
                    )) : <span className="empty-bar" />}
                  </div>
                </div>
              </section>
            </div>

            <section className="dashboard-data-grid">
              <section className="dash-card scorecard-preview">
                <div className="card-heading"><div><Activity size={17} /><b>Scorecard preview</b></div><Link to={match ? `/matches/${encodeURIComponent(match.matchId)}/scorecard` : '/scorecard'}>Full scorecard <ArrowRight size={14} /></Link></div>
                {!scorecard?.innings.length ? <div className="match-empty-state compact"><strong>Scorecard data is not available</strong></div> : scorecard.innings.map(innings => (
                  <div className="dashboard-innings-preview" key={innings.inningsNumber}>
                    <strong>{innings.battingTeam} <span>{innings.totals.runs}/{innings.totals.wickets}</span></strong>
                    <span>{innings.totals.overs} overs - {innings.totals.extras} extras</span>
                  </div>
                ))}
                <Link className="history-shortcut" to="/history"><Clock3 size={14} /> Completed match history</Link>
              </section>
              <section className="dash-card over-summary-card">
                <div className="card-heading"><div><Clock3 size={17} /><b>Latest over</b></div></div>
                {overs.length ? (() => {
                  const over = [...overs].reverse().find(item => item.innings === match?.currentInnings) || overs[overs.length - 1]
                  return <div className="dashboard-over"><strong>Over {over.overNumber + 1}</strong><span>{over.runs} runs - {over.wickets} wickets - {over.extras} extras</span><small>{over.deliveries.map(delivery => delivery.outcome).join(' / ')}</small></div>
                })() : <div className="match-empty-state compact"><strong>No persisted over yet</strong></div>}
              </section>
              <section className="dash-card dashboard-timeline">
                <div className="card-heading"><div><Zap size={17} /><b>Match timeline</b></div><span>{timeline.length} events</span></div>
                {!timeline.length ? <div className="match-empty-state compact"><strong>Match events will appear here</strong></div> : (
                  <ol>{timeline.slice(-8).reverse().map((event, index) => <li key={`${event.seq}-${event.type}-${index}`}><span>{event.type.replaceAll('_', ' ')}</span><strong>{event.description}</strong><small>Delivery {event.seq}</small></li>)}</ol>
                )}
              </section>
            </section>
          </div>
          {match && <MatchDayFour matchId={match.matchId} initialTab="chat" />}
        </div>
      </section>
    </main>
  )
}
