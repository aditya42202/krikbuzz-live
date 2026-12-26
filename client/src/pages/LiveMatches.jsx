import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, Radio, RefreshCw, Search } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import FeaturePage from '../components/layout/FeaturePage.jsx'
import { matchService } from '../services/matchService.js'

export default function LiveMatches() {
  const [searchParams] = useSearchParams()
  const [searchTerm, setSearchTerm] = useState(searchParams.get('q') || '')
  const [matches, setMatches] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadMatches = useCallback(async () => {
    try {
      setMatches(await matchService.list())
      setError('')
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to load matches.')
    } finally {
      setLoading(false)
    }
  }, [])

  const retry = () => {
    setLoading(true)
    loadMatches()
  }

  useEffect(() => { void Promise.resolve().then(loadMatches) }, [loadMatches])

  const filteredMatches = searchTerm.trim()
    ? matches.filter(match => `${match.title} ${match.teamA} ${match.teamB} ${match.venue} ${match.matchId}`.toLowerCase().includes(searchTerm.trim().toLowerCase()))
    : matches

  return (
    <FeaturePage title="Live Matches">
      <label className="matches-search"><Search size={17} aria-hidden="true" /><span className="sr-only">Filter matches</span><input type="search" value={searchTerm} placeholder="Filter by match, team, or venue" onChange={event => setSearchTerm(event.target.value)} /></label>
      {error && <div className="feature-error" role="alert"><span>{error}</span><button type="button" onClick={retry}>Retry</button></div>}
      {loading ? <div className="feature-skeleton" role="status">Loading match data…</div> : filteredMatches.length ? (
        <div className="feature-match-grid">
          {filteredMatches.map(match => (
            <article className="feature-card" key={match.matchId}>
              <div className="feature-card-top"><span className={`feature-status ${match.status}`}>{match.status}</span><span>{match.venue}</span></div>
              <h2>{match.title}</h2>
              <div className="feature-score-line">
                <strong>{match.battingTeam}</strong>
                <b>{match.totalRuns}/{match.totalWickets}</b>
                <span>{match.overs} overs</span>
              </div>
              <div className="feature-score-line secondary"><span>Bowling</span><strong>{match.bowlingTeam}</strong><span>Innings {match.currentInnings}</span></div>
              <div className="feature-card-actions">
                <Link to={`/matches/${encodeURIComponent(match.matchId)}/scorecard`}>Match centre <ArrowRight size={15} /></Link>
                <Link to={`/matches/${encodeURIComponent(match.matchId)}/scorecard`}>Scorecard</Link>
              </div>
            </article>
          ))}
        </div>
      ) : !error && <div className="feature-empty"><Radio size={24} /><strong>{matches.length ? 'No matches found' : 'No matches available'}</strong><p>{matches.length ? 'Adjust the search to find a persisted match.' : 'Matches will appear here when the backend has persisted match data.'}</p><button type="button" onClick={retry}><RefreshCw size={15} /> Retry</button></div>}
    </FeaturePage>
  )
}
