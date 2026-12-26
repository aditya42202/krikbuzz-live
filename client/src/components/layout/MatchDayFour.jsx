import { useCallback, useEffect, useRef, useState } from 'react'
import { MessageCircle, Send, Trophy, TrendingUp } from 'lucide-react'
import useAuth from '../../hooks/useAuth.js'
import useMatchWebSocket, { MATCH_CONNECTION_STATES } from '../../hooks/useMatchWebSocket.js'
import { matchService } from '../../services/matchService.js'
import './match-day-four.css'

const TABS = [
  { id: 'predictions', label: 'Predictions' },
  { id: 'leaderboard', label: 'Leaderboard' },
  { id: 'chat', label: 'Fan chat' },
]
const BUCKETS = ['0-5', '6-10', '11+']

function messageFromError(error) {
  return error.response?.data?.message || 'Unable to load match fan features.'
}

export default function MatchDayFour({ matchId }) {
  const { user } = useAuth()
  const isFan = user?.role === 'fan'
  const [activeTab, setActiveTab] = useState('predictions')
  const [match, setMatch] = useState(null)
  const [myPredictions, setMyPredictions] = useState(null)
  const [leaderboard, setLeaderboard] = useState([])
  const [totalFans, setTotalFans] = useState(0)
  const [currentUserRank, setCurrentUserRank] = useState(null)
  const [messages, setMessages] = useState([])
  const [nextChatCursor, setNextChatCursor] = useState(null)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [chatText, setChatText] = useState('')
  const [chatLoading, setChatLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const messageListRef = useRef(null)

  const loadLeaderboard = useCallback(async () => {
    try {
      const [result, ownRank] = await Promise.all([
        matchService.leaderboard(matchId, { limit: 100 }),
        isFan ? matchService.myLeaderboardRank(matchId) : Promise.resolve(null),
      ])
      setLeaderboard(result.leaderboard)
      setTotalFans(result.total)
      setCurrentUserRank(ownRank)
    } catch (requestError) {
      setError(messageFromError(requestError))
    }
  }, [isFan, matchId])

  const loadChat = useCallback(async () => {
    if (!isFan) return
    setChatLoading(true)
    try {
      const result = await matchService.chat(matchId, { limit: 50 })
      setMessages(result.messages)
      setNextChatCursor(result.nextCursor)
      setError('')
    } catch (requestError) {
      setError(messageFromError(requestError))
    } finally {
      setChatLoading(false)
    }
  }, [isFan, matchId])

  const loadOlderChat = async () => {
    if (!nextChatCursor || loadingOlder) return
    setLoadingOlder(true)
    try {
      const result = await matchService.chat(matchId, { limit: 50, before: nextChatCursor })
      setMessages(previous => [...result.messages, ...previous])
      setNextChatCursor(result.nextCursor)
    } catch (requestError) {
      setError(messageFromError(requestError))
    } finally {
      setLoadingOlder(false)
    }
  }

  const loadCurrentState = useCallback(async () => {
    try {
      const [availableMatches, predictionState] = await Promise.all([
        matchService.list(),
        isFan ? matchService.myPredictions(matchId) : Promise.resolve(null),
      ])
      setMatch(availableMatches.find(item => item.matchId === matchId) || null)
      setMyPredictions(predictionState)
      setError('')
    } catch (requestError) {
      setError(messageFromError(requestError))
    } finally {
      setLoading(false)
    }
  }, [isFan, matchId])

  const handleBall = useCallback(() => {
    void loadCurrentState()
  }, [loadCurrentState])

  const handleMatchEvent = useCallback(event => {
    if (event.type === 'chat' && event.message) {
      setMessages(previous => previous.some(message => message.id === event.message.id)
        ? previous
        : [...previous, event.message].slice(-100))
    }
    if (event.type === 'prediction_locked' || event.type === 'prediction_result') {
      void loadCurrentState()
    }
    if (event.type === 'prediction_result' || event.type === 'leaderboard_update') {
      void loadLeaderboard()
    }
  }, [loadCurrentState, loadLeaderboard])

  const { connectionState } = useMatchWebSocket(matchId, handleBall, 0, handleMatchEvent)

  useEffect(() => {
    void Promise.resolve().then(loadCurrentState)
    void Promise.resolve().then(loadLeaderboard)
    if (isFan) void Promise.resolve().then(loadChat)
    const timer = window.setInterval(() => {
      void loadCurrentState()
    }, 5000)
    return () => window.clearInterval(timer)
  }, [isFan, loadChat, loadCurrentState, loadLeaderboard])

  useEffect(() => {
    if (connectionState !== MATCH_CONNECTION_STATES.CONNECTED) return
    void Promise.resolve().then(loadCurrentState)
    void Promise.resolve().then(loadLeaderboard)
    if (isFan) void Promise.resolve().then(loadChat)
  }, [connectionState, isFan, loadChat, loadCurrentState, loadLeaderboard])

  useEffect(() => {
    const messageList = messageListRef.current
    if (messageList
      && messageList.scrollHeight - messageList.scrollTop - messageList.clientHeight < 100) {
      if (typeof messageList.scrollTo === 'function') {
        messageList.scrollTo({ top: messageList.scrollHeight, behavior: 'smooth' })
      } else {
        messageList.scrollTop = messageList.scrollHeight
      }
    }
  }, [messages])

  const submitPrediction = async bucket => {
    if (!myPredictions || myPredictions.upcomingOver === null) return
    setSubmitting(true)
    setNotice('')
    setError('')
    try {
      await matchService.predict(matchId, {
        innings: myPredictions.currentInnings,
        over: myPredictions.upcomingOver,
        bucket,
      })
      setNotice('Prediction submitted. It cannot be changed.')
      await loadCurrentState()
    } catch (requestError) {
      setError(messageFromError(requestError))
      await loadCurrentState()
    } finally {
      setSubmitting(false)
    }
  }

  const sendMessage = async event => {
    event.preventDefault()
    if (!chatText.trim() || submitting) return
    setSubmitting(true)
    setError('')
    setNotice('')
    try {
      const saved = await matchService.sendChat(matchId, chatText)
      setMessages(previous => previous.some(message => message.id === saved.id)
        ? previous
        : [...previous, saved].slice(-100))
      setChatText('')
    } catch (requestError) {
      const status = requestError.response?.status
      setError(status === 429
        ? 'Rate limit reached. Wait a few seconds before sending another message.'
        : status === 422
          ? 'Your message was not approved by chat moderation.'
          : messageFromError(requestError))
    } finally {
      setSubmitting(false)
    }
  }

  const predictionOpen = Boolean(myPredictions?.isOpen && !myPredictions?.current)
  const currentPrediction = myPredictions?.current

  return (
    <section className="day-four feature-card" aria-label="Match fan features">
      <header className="day-four-heading">
        <div>
          <span className="section-kicker">MATCH CENTRE</span>
          <h2>Play along, live</h2>
        </div>
        <span className={`day-four-live ${connectionState === MATCH_CONNECTION_STATES.CONNECTED ? 'connected' : ''}`}>
          <i /> {connectionState === MATCH_CONNECTION_STATES.CONNECTED ? 'LIVE UPDATES' : 'CONNECTING'}
        </span>
      </header>
      <div className="day-four-match-line">
        <strong>{match?.title || 'Match'}</strong>
        {match?.status === 'live' && <span>INNINGS {match.currentInnings} · OVER {match.currentOver + 1}</span>}
      </div>
      <div className="day-four-tabs" role="tablist" aria-label="Fan features">
        {TABS.map(tab => (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={activeTab === tab.id ? 'active' : ''}
            key={tab.id}
            onClick={() => { setActiveTab(tab.id); setError(''); setNotice('') }}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {error && <div className="feature-error" role="alert">{error}</div>}
      {notice && <p className="day-four-notice" role="status">{notice}</p>}

      {activeTab === 'predictions' && (
        <div className="day-four-panel" role="tabpanel">
          {!isFan ? (
            <p className="day-four-muted">Sign in with a fan account to submit predictions.</p>
          ) : loading ? (
            <p className="day-four-muted" role="status">Loading prediction window…</p>
          ) : (
            <>
              <div className="prediction-window">
                <div>
                  <small>UPCOMING OVER</small>
                  <strong>{myPredictions?.upcomingOver == null ? '—' : myPredictions.upcomingOver + 1}</strong>
                  <span>Innings {myPredictions?.currentInnings ?? match?.currentInnings ?? '—'}</span>
                </div>
                <span className={`prediction-lock ${predictionOpen ? 'open' : ''}`}>
                  <i /> {predictionOpen ? 'PREDICTIONS OPEN' : currentPrediction ? 'PREDICTION LOCKED' : 'OVER IN PROGRESS'}
                </span>
              </div>
              {predictionOpen ? (
                <>
                  <p className="day-four-muted">How many runs will be scored in the upcoming over?</p>
                  <div className="prediction-buckets">
                    {BUCKETS.map(bucket => (
                      <button
                        type="button"
                        key={bucket}
                        disabled={submitting}
                        onClick={() => void submitPrediction(bucket)}
                      >
                        <strong>{bucket}</strong><span>RUNS</span>
                      </button>
                    ))}
                  </div>
                </>
              ) : currentPrediction ? (
                <div className="prediction-receipt">
                  <span>Your pick</span><strong>{currentPrediction.bucket} runs</strong>
                  <span>{currentPrediction.status === 'scored' ? `+${currentPrediction.points} points · ${currentPrediction.actualRuns} actual runs` : 'Locked until the over is scored'}</span>
                </div>
              ) : (
                <p className="day-four-muted">This over has started or the match is complete. The next prediction window opens before the next over.</p>
              )}
              <div className="prediction-history">
                <strong>Recent picks</strong>
                {!myPredictions?.predictions?.length
                  ? <p className="day-four-muted">Your submitted predictions will appear here.</p>
                  : myPredictions.predictions.slice(0, 6).map(prediction => (
                    <div className="prediction-history-row" key={prediction._id}>
                      <span>Innings {prediction.innings} · Over {prediction.over + 1}</span>
                      <strong>{prediction.bucket}</strong>
                      <span>{prediction.status === 'scored' ? `+${prediction.points} pts` : 'Locked'}</span>
                    </div>
                  ))}
              </div>
            </>
          )}
        </div>
      )}

      {activeTab === 'leaderboard' && (
        <div className="day-four-panel" role="tabpanel">
          <div className="leaderboard-summary">
            <div><Trophy size={18} /><span>Match leaderboard</span></div>
            {currentUserRank && <strong>Your rank #{currentUserRank}</strong>}
          </div>
          {loading && !leaderboard.length ? <p className="day-four-muted">Loading standings…</p> : leaderboard.length ? (
            <>
              <div className="leaderboard-podium">
                {leaderboard.slice(0, 3).map((fan, index) => (
                  <article className={`podium-card place-${index + 1}`} key={fan.userId}>
                    <span>#{fan.rank}</span><strong>{fan.name}</strong><b>{fan.points} pts</b>
                  </article>
                ))}
              </div>
              <div className="leaderboard-table-wrap">
                <table className="leaderboard-table">
                  <thead><tr><th>Rank / Fan</th><th>Points</th><th>Exact</th><th>Accuracy</th><th>Predictions</th></tr></thead>
                  <tbody>
                    {leaderboard.map(fan => (
                      <tr key={fan.userId} className={fan.userId === user?.id ? 'current-fan' : ''}>
                        <th>#{fan.rank} · {fan.name}</th>
                        <td>{fan.points}</td><td>{fan.exactPredictions}</td><td>{fan.accuracy}%</td><td>{fan.totalPredictions}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="day-four-muted">{totalFans} fan{totalFans === 1 ? '' : 's'} ranked · standings update after each scored over.</p>
            </>
          ) : <p className="day-four-muted">No predictions have been scored yet. Make the first pick before an over begins.</p>}
        </div>
      )}

      {activeTab === 'chat' && (
        <div className="day-four-panel" role="tabpanel">
          {!isFan ? <p className="day-four-muted">Sign in with a fan account to view and join match chat.</p> : (
            <>
              <div className="chat-status">
                <MessageCircle size={16} /><strong>Fan chat</strong>
                <span className={connectionState === MATCH_CONNECTION_STATES.CONNECTED ? 'connected' : ''}>
                  <i /> {connectionState === MATCH_CONNECTION_STATES.CONNECTED ? 'Connected' : 'Reconnecting'}
                </span>
              </div>
              {nextChatCursor && (
                <button className="chat-load-older" type="button" disabled={loadingOlder} onClick={() => void loadOlderChat()}>
                  {loadingOlder ? 'Loading…' : 'Load earlier messages'}
                </button>
              )}
              <div className="chat-messages" ref={messageListRef} aria-live="polite">
                {chatLoading && !messages.length
                  ? <p className="day-four-muted chat-empty" role="status">Loading recent messages…</p>
                  : messages.length ? messages.map(message => (
                  <article className={`chat-message ${message.userId === user?.id ? 'own' : ''}`} key={message.id}>
                    <div><strong>{message.name}</strong><time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time></div>
                    <p>{message.text}</p>
                  </article>
                )) : <p className="day-four-muted chat-empty">No messages yet. Start the conversation.</p>}
              </div>
              <form className="chat-compose" onSubmit={sendMessage}>
                <label className="sr-only" htmlFor={`chat-${matchId}`}>Write a match chat message</label>
                <input
                  id={`chat-${matchId}`}
                  maxLength={500}
                  value={chatText}
                  placeholder="Share a thought about the match…"
                  onChange={event => setChatText(event.target.value)}
                />
                <span>{chatText.length}/500</span>
                <button type="submit" disabled={!chatText.trim() || submitting} aria-label="Send message"><Send size={16} /></button>
              </form>
            </>
          )}
        </div>
      )}
      <footer className="day-four-footer"><TrendingUp size={14} /> Predictions are scored only after the over is complete.</footer>
    </section>
  )
}
