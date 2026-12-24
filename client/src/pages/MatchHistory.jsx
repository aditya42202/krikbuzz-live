import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, History, RefreshCw } from 'lucide-react'
import { Link } from 'react-router-dom'
import FeaturePage from '../components/layout/FeaturePage.jsx'
import { matchService } from '../services/matchService.js'

export default function MatchHistory() {
  const [matches, setMatches] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      setMatches(await matchService.history())
      setError('')
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to load match history.')
    } finally {
      setLoading(false)
    }
  }, [])

  const retry = () => {
    setLoading(true)
    load()
  }

  useEffect(() => { void Promise.resolve().then(load) }, [load])

  return (
    <FeaturePage title="Match History">
      {error && <div className="feature-error" role="alert"><span>{error}</span><button type="button" onClick={retry}>Retry</button></div>}
      {loading ? <div className="feature-skeleton" role="status">Loading completed matches…</div> : matches.length ? (
        <div className="feature-match-grid">
          {matches.map(({ match, result, innings }) => (
            <article className="feature-card" key={match.matchId}>
              <div className="feature-card-top"><span className="feature-status completed">COMPLETED</span><span>{new Date(match.updatedAt).toLocaleString()}</span></div>
              <h2>{match.title}</h2>
              <strong className="history-result">{result}</strong>
              {innings.map(item => (
                <div className="history-innings" key={item.inningsNumber}>
                  <span>Innings {item.inningsNumber} · {item.battingTeam}</span>
                  <b>{item.totals.runs}/{item.totals.wickets}</b>
                  <small>{item.totals.overs} overs · {item.totals.extras} extras</small>
                </div>
              ))}
              <Link className="history-scorecard-link" to={`/matches/${encodeURIComponent(match.matchId)}/scorecard`}>Historical scorecard <ArrowRight size={15} /></Link>
            </article>
          ))}
        </div>
      ) : !error && <div className="feature-empty"><History size={24} /><strong>No completed matches yet</strong><p>Completed demo and match records will be retained here.</p><button type="button" onClick={load}><RefreshCw size={15} /> Retry</button></div>}
    </FeaturePage>
  )
}
