import { useCallback, useEffect, useRef, useState } from 'react'
import { MessageCircle, Send, Sparkles, Trophy, TrendingUp } from 'lucide-react'
import useAuth from '../../hooks/useAuth.js'
import useMatchWebSocket, { MATCH_CONNECTION_STATES } from '../../hooks/useMatchWebSocket.js'
import { matchService } from '../../services/matchService.js'
import './match-day-four.css'

const TABS = [
  { id: 'predictions', label: 'Predictions' },
  { id: 'leaderboard', label: 'Leaderboard' },
  { id: 'chat', label: 'Fan chat' },
  { id: 'ai', label: 'Match AI' },
]
const BUCKETS = ['0-5', '6-10', '11+']
const AI_SUGGESTIONS = [
  'Who is the highest scorer?',
  'What is the current run rate?',
  'What happened in the previous over?',
]

function messageFromError(error) {
  return error.response?.data?.message || 'Unable to load match fan features.'
}

export default function MatchDayFour({ matchId, initialTab = 'predictions' }) {
  const { user } = useAuth()
  const isFan = user?.role === 'fan'
  const [activeTab, setActiveTab] = useState(initialTab)
  const [match, setMatch] = useState(null)
  const [myPredictions, setMyPredictions] = useState(null)
  const [leaderboard, setLeaderboard] = useState([])
  const [totalFans, setTotalFans] = useState(0)
  const [currentUserRank, setCurrentUserRank] = useState(null)
  const [messages, setMessages] = useState([])
  const [nextChatCursor, setNextChatCursor] = useState(null)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [chatText, setChatText] = useState('')
  const [aiOverview, setAiOverview] = useState(null)
  const [aiQuestion, setAiQuestion] = useState('')
  const [aiConversation, setAiConversation] = useState([])
  const [aiLoading, setAiLoading] = useState(false)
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

  const loadAIOverview = useCallback(async () => {
    try {
      setAiOverview(await matchService.ai(matchId))
    } catch (requestError) {
      setError(messageFromError(requestError))
    }
  }, [matchId])

  const handleBall = useCallback(() => {
    void loadCurrentState()
    void loadAIOverview()
  }, [loadAIOverview, loadCurrentState])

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
    if (event.type === 'ai_commentary') {
      setAiOverview(previous => ({
        ...previous,
        commentary: [...(previous?.commentary || []).filter(item => item.seq !== event.seq), {
          seq: event.seq,
          innings: event.innings,
          overNumber: event.overNumber,
          ballNumber: event.ballNumber,
          text: event.commentary,
          status: event.status,
        }].sort((left, right) => left.seq - right.seq).slice(-12),
      }))
    }
    if (event.type === 'ai_summary') {
      setAiOverview(previous => ({
        ...previous,
        summaries: [...(previous?.summaries || []).filter(item => item.innings !== event.innings), {
          innings: event.innings,
          status: 'generated',
          highlights: event.highlights,
        }].sort((left, right) => left.innings - right.innings),
      }))
    }
  }, [loadCurrentState, loadLeaderboard])

  const { connectionState } = useMatchWebSocket(matchId, handleBall, 0, handleMatchEvent)

  useEffect(() => {
    void Promise.resolve().then(loadCurrentState)
    void Promise.resolve().then(loadLeaderboard)
    if (isFan) void Promise.resolve().then(loadChat)
    void Promise.resolve().then(loadAIOverview)
    const timer = window.setInterval(() => {
      void loadCurrentState()
      void loadAIOverview()
    }, 10000)
    return () => window.clearInterval(timer)
  }, [isFan, loadAIOverview, loadChat, loadCurrentState, loadLeaderboard])

  useEffect(() => {
    if (connectionState !== MATCH_CONNECTION_STATES.CONNECTED) return
    void Promise.resolve().then(loadCurrentState)
    void Promise.resolve().then(loadLeaderboard)
    if (isFan) void Promise.resolve().then(loadChat)
    void Promise.resolve().then(loadAIOverview)
  }, [connectionState, isFan, loadAIOverview, loadChat, loadCurrentState, loadLeaderboard])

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

  const askMatch = async event => {
    event.preventDefault()
    const question = aiQuestion.trim()
    if (!question || aiLoading) return
    setAiLoading(true)
    setError('')
    setAiConversation(previous => [...previous, { role: 'user', text: question }].slice(-12))
    setAiQuestion('')
    try {
      const answer = await matchService.ask(matchId, question)
      setAiConversation(previous => [...previous, { role: 'assistant', text: answer }].slice(-12))
    } catch (requestError) {
      setError(messageFromError(requestError))
    } finally {
      setAiLoading(false)
    }
  }

  const predictionOpen = Boolean(myPredictions?.isOpen && !myPredictions?.current)
  const currentPrediction = myPredictions?.current
  const commentaryEntries = aiOverview?.commentary || []
  const commentaryAvailability = commentaryEntries.some(item => item.status === 'generated')
    ? 'AI COMMENTARY ACTIVE'
    : commentaryEntries.some(item => item.status === 'failed')
      ? 'AI TEMPORARILY UNAVAILABLE'
      : commentaryEntries.some(item => item.status === 'pending' || item.status === 'generating')
        ? 'GENERATING COMMENTARY'
        : 'AWAITING FIRST DELIVERY'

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
      {activeTab === 'ai' && (
        <div className="day-four-panel ai-match-panel" role="tabpanel">
          <div className="ai-match-heading">
            <div><Sparkles size={17} /><strong>AI match centre</strong></div>
            <span>{commentaryAvailability}</span>
          </div>
          <section aria-label="AI ball-by-ball commentary" className="ai-commentary-list">
            <h3>Ball-by-ball commentary</h3>
            {aiOverview?.commentary?.length ? aiOverview.commentary.slice(-5).reverse().map(item => (
              <article className="ai-commentary-item" key={`${item.innings}-${item.seq}`}>
                <small>INNINGS {item.innings} · {item.overNumber + 1}.{item.ballNumber}</small>
                <p>{item.status === 'generated' ? item.text : item.status === 'failed' ? 'AI commentary is temporarily unavailable for this delivery.' : item.status === 'unavailable' ? 'AI commentary is not available for this delivery.' : 'Generating commentary…'}</p>
              </article>
            )) : <p className="day-four-muted">Commentary will appear after the next persisted delivery.</p>}
          </section>
          <section className="ai-summary" aria-label="AI innings summary">
            <h3>Innings highlights</h3>
            {aiOverview?.summaries?.some(item => item.status === 'generated') ? (
              aiOverview.summaries.filter(item => item.status === 'generated').map(item => (
                <div className="ai-summary-innings" key={item.innings}>
                  <strong>Innings {item.innings}</strong>
                  <ol>{item.highlights.map((highlight, index) => <li key={`${index}-${highlight}`}>{highlight}</li>)}</ol>
                </div>
              ))
            ) : aiOverview?.summaries?.some(item => ['failed', 'unavailable'].includes(item.status)) ? (
              <p className="day-four-muted">A three-highlight summary is not available for this innings.</p>
            ) : aiOverview?.summaries?.some(item => item.status === 'generating') ? (
              <p className="day-four-muted" role="status">Selecting three verified innings highlights…</p>
            ) : (
              <p className="day-four-muted">The verified innings summary is generated when the innings is complete.</p>
            )}
          </section>
          <section className="ai-ask" aria-label="Ask the match">
            <h3>Ask the Match</h3>
            {user ? (
              <>
                <div className="ai-suggestions">
                  {AI_SUGGESTIONS.map(question => (
                    <button type="button" key={question} disabled={aiLoading} onClick={() => setAiQuestion(question)}>{question}</button>
                  ))}
                </div>
                <div className="ai-conversation" aria-live="polite">
                  {aiConversation.map((message, index) => (
                    <p className={`ai-message ${message.role}`} key={`${index}-${message.text}`}>
                      <strong>{message.role === 'user' ? 'You' : 'Match AI'}</strong>{message.text}
                    </p>
                  ))}
                  {aiLoading && <p className="day-four-muted" role="status">Checking verified match data…</p>}
                </div>
                <form className="chat-compose" onSubmit={askMatch}>
                  <label className="sr-only" htmlFor={`ask-match-${matchId}`}>Ask a question about this match</label>
                  <input
                    id={`ask-match-${matchId}`}
                    maxLength={300}
                    value={aiQuestion}
                    placeholder="Ask about saved match statistics…"
                    onChange={event => setAiQuestion(event.target.value)}
                  />
                  <span>{aiQuestion.length}/300</span>
                  <button type="submit" disabled={!aiQuestion.trim() || aiLoading} aria-label="Ask the match"><Send size={16} /></button>
                </form>
              </>
            ) : <p className="day-four-muted">Sign in to ask questions about verified match data.</p>}
          </section>
        </div>
      )}
      <footer className="day-four-footer"><TrendingUp size={14} /> Match updates and AI insights use persisted delivery data.</footer>
    </section>
  )
}
