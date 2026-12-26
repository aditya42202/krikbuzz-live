import { useCallback, useEffect, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { useParams } from 'react-router-dom'
import FeaturePage from '../components/layout/FeaturePage.jsx'
import MatchDayFour from '../components/layout/MatchDayFour.jsx'
import { matchService } from '../services/matchService.js'

function InningsTables({ innings }) {
  return (
    <section className="feature-card scorecard-innings">
      <div className="feature-card-top"><span>INNINGS {innings.inningsNumber}</span><span>{innings.status.replace('_', ' ')}</span></div>
      <h2>{innings.battingTeam} batting</h2>
      <div className="feature-table-wrap">
        <table>
          <thead><tr><th>Batsman</th><th>Dismissal</th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr></thead>
          <tbody>{innings.batting.map(player => (
            <tr key={player.name}><th>{player.name}</th><td>{player.dismissal}</td><td>{player.runs}</td><td>{player.balls}</td><td>{player.fours}</td><td>{player.sixes}</td><td>{player.strikeRate.toFixed(2)}</td></tr>
          ))}</tbody>
        </table>
      </div>
      <p className="scorecard-extras">Extras: {innings.totals.extras} (Wd {innings.totals.extrasByType.wides}, Nb {innings.totals.extrasByType.noBalls}, B {innings.totals.extrasByType.byes}, Lb {innings.totals.extrasByType.legByes})</p>
      <div className="scorecard-total"><strong>{innings.totals.runs}/{innings.totals.wickets}</strong><span>{innings.totals.overs} overs · RR {innings.totals.runRate.toFixed(2)}</span></div>
      <h3>Fall of wickets</h3>
      {!innings.fallOfWickets.length ? <p className="feature-muted">No wickets recorded.</p> : (
        <div className="fall-of-wickets">{innings.fallOfWickets.map(item => (
          <span key={item.seq}>{item.wicket}-{item.score} ({item.batter}, {item.over} ov)</span>
        ))}</div>
      )}
      <h3>{innings.bowlingTeam} bowling</h3>
      <div className="feature-table-wrap">
        <table>
          <thead><tr><th>Bowler</th><th>O</th><th>M</th><th>R</th><th>W</th><th> Econ</th></tr></thead>
          <tbody>{innings.bowling.map(player => (
            <tr key={player.name}><th>{player.name}</th><td>{player.overs}</td><td>{player.maidens}</td><td>{player.runs}</td><td>{player.wickets}</td><td>{player.economy.toFixed(2)}</td></tr>
          ))}</tbody>
        </table>
      </div>
      <h3>Over summary</h3>
      {!innings.overs.length ? <p className="feature-muted">No persisted deliveries yet.</p> : innings.overs.map(over => (
        <div className="scorecard-over" key={`${over.innings}-${over.overNumber}`}>
          <strong>Over {over.overNumber + 1}</strong><span>{over.runs} runs · {over.wickets} wickets · {over.extras} extras</span>
          <small>{over.deliveries.map(delivery => delivery.outcome).join(' · ')}</small>
        </div>
      ))}
    </section>
  )
}

export default function Scorecard() {
  const { id } = useParams()
  const [matches, setMatches] = useState([])
  const [selectedId, setSelectedId] = useState(id || '')
  const [scorecard, setScorecard] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const activeRequest = useRef(0)

  const load = useCallback(async () => {
    const requestId = ++activeRequest.current
    try {
      const available = await matchService.list()
      if (requestId !== activeRequest.current) return
      setMatches(available)
      const matchId = id || selectedId || available.find(match => match.status === 'live')?.matchId || available[0]?.matchId
      if (!matchId) {
        setScorecard(null)
        setError('')
        return
      }
      if (!id) setSelectedId(matchId)
      const nextScorecard = await matchService.scorecard(matchId)
      if (requestId !== activeRequest.current) return
      setScorecard(nextScorecard)
      setError('')
    } catch (requestError) {
      if (requestId !== activeRequest.current) return
      setError(requestError.response?.data?.message || 'Unable to load the persisted scorecard.')
    } finally {
      if (requestId === activeRequest.current) setLoading(false)
    }
  }, [id, selectedId])

  const retry = () => {
    setLoading(true)
    load()
  }

  useEffect(() => {
    void Promise.resolve().then(load)
    return () => { activeRequest.current += 1 }
  }, [load])

  return (
    <FeaturePage title="Complete Scorecard">
      {!id && <label className="feature-select">Match
        <select value={selectedId} onChange={event => { setLoading(true); setSelectedId(event.target.value) }}>
          <option value="">Select a match</option>
          {matches.map(match => <option value={match.matchId} key={match.matchId}>{match.title} · {match.status}</option>)}
        </select>
      </label>}
      {error && <div className="feature-error" role="alert"><span>{error}</span><button type="button" onClick={retry}>Retry</button></div>}
      {loading ? <div className="feature-skeleton" role="status">Loading scorecard…</div> : scorecard ? (
        <>
          <div className="feature-card scorecard-match-heading"><span className={`feature-status ${scorecard.status}`}>{scorecard.status}</span><h2>{scorecard.title}</h2></div>
          {scorecard.innings.map(innings => <InningsTables key={innings.inningsNumber} innings={innings} />)}
          <MatchDayFour key={scorecard.matchId || selectedId || id} matchId={scorecard.matchId || selectedId || id} />
        </>
      ) : !error && <div className="feature-empty"><strong>No scorecard data</strong><p>Select a match with saved ball records to view its scorecard.</p><button type="button" onClick={retry}><RefreshCw size={15} /> Retry</button></div>}
    </FeaturePage>
  )
}
