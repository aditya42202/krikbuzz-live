import { useCallback, useEffect, useRef, useState } from 'react'
import { BarChart3, RefreshCw, Target } from 'lucide-react'
import FeaturePage from '../components/layout/FeaturePage.jsx'
import { matchService } from '../services/matchService.js'

const CHART_WIDTH = 640
const CHART_HEIGHT = 220
const CHART_PADDING = { top: 18, right: 20, bottom: 34, left: 36 }

function ManhattanChart({ innings }) {
  const overs = innings.overs
  const maxRuns = Math.max(1, ...overs.map(over => over.runs))
  const plotWidth = CHART_WIDTH - CHART_PADDING.left - CHART_PADDING.right
  const plotHeight = CHART_HEIGHT - CHART_PADDING.top - CHART_PADDING.bottom
  const slot = plotWidth / Math.max(overs.length, 1)
  const barWidth = Math.min(34, slot * 0.62)

  return (
    <article className="feature-card analytics-chart-card">
      <div className="feature-card-top"><span>INNINGS {innings.innings}</span><span>{innings.battingTeam}</span></div>
      <h2>Runs by over</h2>
      {!overs.length ? <p className="feature-muted">No persisted deliveries for this innings yet.</p> : (
        <div className="analytics-chart-scroll">
          <svg className="analytics-chart" viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`} role="img" aria-label={`${innings.battingTeam} runs and wickets by over`}>
            {[0, 0.5, 1].map(fraction => {
              const y = CHART_PADDING.top + plotHeight * (1 - fraction)
              return <g key={fraction}><line x1={CHART_PADDING.left} x2={CHART_WIDTH - CHART_PADDING.right} y1={y} y2={y} className="chart-gridline" /><text x={CHART_PADDING.left - 8} y={y + 4} textAnchor="end">{Math.round(maxRuns * fraction)}</text></g>
            })}
            {overs.map((over, index) => {
              const height = over.runs / maxRuns * plotHeight
              const x = CHART_PADDING.left + index * slot + (slot - barWidth) / 2
              const y = CHART_PADDING.top + plotHeight - height
              return <g key={over.overNumber}>
                <rect x={x} y={y} width={barWidth} height={height} rx="4" className="chart-bar" />
                {over.wickets > 0 && <circle cx={x + barWidth / 2} cy={Math.max(CHART_PADDING.top + 6, y - 8)} r="5" className="chart-wicket" />}
                <text x={x + barWidth / 2} y={CHART_HEIGHT - 12} textAnchor="middle">{over.overNumber + 1}</text>
              </g>
            })}
          </svg>
        </div>
      )}
      <p className="feature-muted">Each bar uses saved ball totals; red markers show recorded wickets.</p>
    </article>
  )
}

function WormChart({ innings }) {
  const maxOver = Math.max(1, ...innings.flatMap(item => item.points.map(point => point.over)))
  const maxRuns = Math.max(1, ...innings.flatMap(item => item.points.map(point => point.runs)))
  const plotWidth = CHART_WIDTH - CHART_PADDING.left - CHART_PADDING.right
  const plotHeight = CHART_HEIGHT - CHART_PADDING.top - CHART_PADDING.bottom
  const colors = ['#16d9a5', '#55b6ff']

  return (
    <article className="feature-card analytics-chart-card">
      <div className="feature-card-top"><span>INNINGS COMPARISON</span><BarChart3 size={15} /></div>
      <h2>Score progression</h2>
      <div className="analytics-chart-scroll">
        <svg className="analytics-chart" viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`} role="img" aria-label="Innings score progression from persisted deliveries">
          {[0, 0.5, 1].map(fraction => {
            const y = CHART_PADDING.top + plotHeight * (1 - fraction)
            return <g key={fraction}><line x1={CHART_PADDING.left} x2={CHART_WIDTH - CHART_PADDING.right} y1={y} y2={y} className="chart-gridline" /><text x={CHART_PADDING.left - 8} y={y + 4} textAnchor="end">{Math.round(maxRuns * fraction)}</text></g>
          })}
          {innings.map((item, index) => {
            const points = item.points.map(point => {
              const x = CHART_PADDING.left + point.over / maxOver * plotWidth
              const y = CHART_PADDING.top + plotHeight - point.runs / maxRuns * plotHeight
              return `${x},${y}`
            }).join(' ')
            return <polyline key={item.innings} points={points} fill="none" stroke={colors[index % colors.length]} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
          })}
        </svg>
      </div>
      <div className="analytics-legend">{innings.map((item, index) => <span key={item.innings}><i style={{ background: colors[index % colors.length] }} />Innings {item.innings} · {item.battingTeam}</span>)}</div>
    </article>
  )
}

function AnalyticsContent({ analytics }) {
  return (
    <>
      <section className="analytics-rate-grid" aria-label="Run rate analysis">
        <article className="feature-card"><span>Current run rate</span><strong>{analytics.runRate?.current?.toFixed(2) ?? '—'}</strong></article>
        <article className="feature-card"><span>Required run rate</span><strong>{analytics.runRate?.required?.toFixed(2) ?? '—'}</strong></article>
        <article className="feature-card"><span>Projected score</span><strong>{analytics.runRate?.projectedScore ?? '—'}</strong></article>
        <article className="feature-card"><span>Target progress</span><strong>{analytics.runRate?.targetProgress ? `${analytics.runRate.targetProgress.percentage}%` : '—'}</strong>
          {analytics.runRate?.targetProgress && <small>{analytics.runRate.targetProgress.runs}/{analytics.runRate.target} · {analytics.runRate.targetProgress.remainingRuns} required</small>}
        </article>
      </section>
      <div className="analytics-chart-grid">
        {analytics.manhattan.map(item => <ManhattanChart key={item.innings} innings={item} />)}
        <WormChart innings={analytics.worm} />
      </div>
      <section className="feature-card analytics-partnerships">
        <h2>Partnerships</h2>
        {!analytics.partnerships.length ? <p className="feature-muted">No persisted partnerships yet.</p> : (
          <div className="analytics-partnership-list">{analytics.partnerships.map((partnership, index) => (
            <article key={`${partnership.innings}-${index}`}>
              <span>Innings {partnership.innings} · {partnership.battingTeam}</span>
              <strong>{partnership.runs} runs</strong>
              <small>{partnership.batters.join(' & ') || 'Batter details unavailable'} · {partnership.balls} balls · {partnership.durationSeconds === null ? 'duration unavailable' : `${partnership.durationSeconds}s`}</small>
              <small>{partnership.wicketEnded ? `Ended at wicket ${partnership.wicketEnded} · ${partnership.dismissedBatter}` : 'Unbroken partnership'}</small>
            </article>
          ))}</div>
        )}
      </section>
      <section className="analytics-chart-grid">
        {analytics.fallOfWickets.map(innings => (
          <article className="feature-card" key={innings.innings}>
            <h2>Fall of wickets · {innings.battingTeam}</h2>
            {!innings.wickets.length ? <p className="feature-muted">No wickets recorded.</p> : innings.wickets.map(wicket => (
              <p className="analytics-fow" key={wicket.seq}><strong>{wicket.wicket}-{wicket.score}</strong><span>{wicket.batter} · over {wicket.over}</span></p>
            ))}
          </article>
        ))}
        <article className="feature-card analytics-wagon-wheel">
          <div className="feature-card-top"><span>WAGON WHEEL</span><Target size={15} /></div>
          <h2>Shot directions unavailable</h2>
          <p>{analytics.wagonWheel.reason}</p>
        </article>
      </section>
    </>
  )
}

export default function Analytics() {
  const [matches, setMatches] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [analytics, setAnalytics] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const requestId = useRef(0)

  const load = useCallback(async () => {
    const currentRequest = ++requestId.current
    try {
      const availableMatches = await matchService.list()
      if (currentRequest !== requestId.current) return
      setMatches(availableMatches)
      const matchId = selectedId || availableMatches.find(match => match.status === 'live')?.matchId || availableMatches[0]?.matchId
      if (!matchId) {
        setAnalytics(null)
        setSelectedId('')
        setError('')
        return
      }
      if (selectedId !== matchId) setSelectedId(matchId)
      const result = await matchService.analytics(matchId)
      if (currentRequest !== requestId.current) return
      setAnalytics(result)
      setError('')
    } catch (requestError) {
      if (currentRequest !== requestId.current) return
      setError(requestError.response?.data?.message || 'Unable to load persisted match analytics.')
    } finally {
      if (currentRequest === requestId.current) setLoading(false)
    }
  }, [selectedId])

  useEffect(() => {
    void Promise.resolve().then(load)
    return () => { requestId.current += 1 }
  }, [load])

  return (
    <FeaturePage title="Cricket Analytics">
      <div className="analytics-toolbar">
        <label className="feature-select">Match
          <select value={selectedId} onChange={event => { setLoading(true); setSelectedId(event.target.value) }}>
            <option value="">Select a match</option>
            {matches.map(match => <option value={match.matchId} key={match.matchId}>{match.title} · {match.status}</option>)}
          </select>
        </label>
        <button type="button" className="analytics-refresh" onClick={() => { setLoading(true); void load() }} disabled={loading}><RefreshCw size={15} /> Refresh</button>
      </div>
      {error && <div className="feature-error" role="alert"><span>{error}</span><button type="button" onClick={() => { setLoading(true); void load() }}>Retry</button></div>}
      {loading ? <div className="feature-skeleton" role="status">Loading persisted analytics…</div> : analytics ? <AnalyticsContent analytics={analytics} /> : !error && (
        <div className="feature-empty"><BarChart3 size={24} /><strong>No match data to analyze</strong><p>Analytics appear when match deliveries are persisted.</p></div>
      )}
    </FeaturePage>
  )
}
