# Krikbuzz Live Architecture

## Frontend

- `client/src/pages`: public and authenticated screens
- `client/src/components/layout`: navigation and shared layout components
- `client/src/components/common`: reusable UI controls and feedback components
- `client/src/context/AuthContext.jsx`: session state and restoration
- `client/src/hooks/useAuth.js`: authentication context hook
- `client/src/routes`: public, protected, and administrator route guards
- `client/src/services/api.js`: Axios API client and JWT request interceptor
- `client/src/services/authService.js`: signup, login, session restore, and logout requests
- `client/src/services/matchService.js`: match list, ball feed, scorecard, player, over, timeline, and history requests
- `client/src/services/adminService.js`: administrator monitoring and user/simulator controls
- `client/src/pages/Dashboard.jsx`: WebSocket-updated scoreboard and ball feed, partnership/player figures, persisted over summary, timeline, scorecard preview, and connection status
- `client/src/hooks/useMatchWebSocket.js`: native WebSocket subscription, ordered event validation/deduplication, sequence-gap recovery, and exponential reconnect
- `client/src/pages/LiveMatches.jsx`: match list based on backend match records
- `client/src/pages/Scorecard.jsx`: historical or current innings scorecards and over delivery details
- `client/src/components/layout/MatchDayFour.jsx`: scorecard-integrated predictions, match leaderboard, fan chat, Gemini commentary, innings highlights, and Ask the Match
- `client/src/components/layout/match-day-four.css`: responsive styling for match-centre and AI features
- `client/src/pages/MatchHistory.jsx`: completed match records and innings summaries
- `client/src/pages/AdminPanel.jsx`: backend monitoring, account status management, and protected simulator controls
- `client/src/App.css`: landing, dashboard, match centre, authentication, and profile styles

The dashboard loads its initial state from `GET /api/matches` and persisted analytics, then subscribes to the selected match over `/ws`. WebSocket ball events update the score, over, timeline, and recent feed without reloading the page. A 30-second REST refresh is retained for fallback and analytics not represented in the event payload. The hook resumes from the last processed sequence, deduplicates, reconnects with capped exponential backoff, and exposes the actual connection state.

## Backend

- `server/server.js`: environment validation, MongoDB retry lifecycle, index initialization, optional administrator provisioning, demo match bootstrap, completed-over prediction scoring, HTTP startup after database initialization, and graceful shutdown
- `server/app.js`: Express middleware and route registration
- `server/config/database.js`: Mongoose connection lifecycle
- `server/models/User.js`: accounts and password hashing
- `server/models/Match.js`: match identity, teams, venue, innings/scoreboard state, and simulator sequence checkpoint
- `server/models/Innings.js`: innings score, legal-ball count, run rate, extras, batter strike state, target, and processing checkpoint
- `server/models/Ball.js`: persisted delivery records with unique `(matchId, seq)` index and independently updated AI commentary status
- `server/models/Prediction.js`: per-user/per-over picks with a unique `(userId, matchId, innings, over)` index and scored points
- `server/models/ChatMessage.js`: moderation-approved chat messages with a match/time pagination index
- `server/models/ChatRateLimit.js`: per-user sliding-window message timestamps updated atomically in MongoDB
- `server/models/AiUsage.js`: globally shared per-UTC-day Gemini request budget
- `server/models/AiRateLimit.js`: per-user Ask the Match sliding-window limit
- `server/controllers/authController.js`: signup, login, logout, and profile behavior
- `server/controllers/matchController.js`: match list, persisted delivery history/analytics, and simulator control
- `server/controllers/fanMatchController.js`: prediction, leaderboard, and chat API request handling
- `server/controllers/aiMatchController.js`: AI overview and authenticated match-question API request handling
- `server/controllers/adminController.js`: admin-only monitoring and account status management
- `server/routes/authRoutes.js`: authentication endpoints
- `server/routes/healthRoutes.js`: health endpoint
- `server/routes/matchRoutes.js`: public match data and authenticated administrator simulator route
- `server/routes/adminRoutes.js`: authenticated administrator monitoring and user routes
- `server/middleware/authMiddleware.js`: JWT validation and active-user lookup
- `server/middleware/loginRateLimit.js`: per-client login attempt window
- `server/middleware/roleMiddleware.js`: role authorization guard
- `server/services/matchService.js`: idempotent demo match and innings initialization
- `server/services/ballSimulator.js`: one process-local scheduler per match, immediate first delivery, bounded tick interval, and retry of pending persisted balls; completed matches stop their scheduler
- `server/services/adminProvisioning.js`: configured administrator creation and credential-verified promotion of an existing account
- `server/services/scoreboardService.js`: idempotent innings and match checkpoint advancement
- `server/services/predictionService.js`: immutable predictions, score-once point allocation, and private-field-safe ranking aggregation
- `server/services/chatService.js`: atomic persistent rate limiting, moderated chat persistence, and history pagination
- `server/services/moderationService.js`: fail-closed chat moderation through the shared Gemini service
- `server/services/geminiService.js`: official Gemini `generateContent` client, shared daily budget, bounded retries, and timeout
- `server/services/aiMatchService.js`: fact-grounded questions, asynchronous per-ball commentary, and three-highlight innings summaries
- `server/services/matchAnalytics.js`: scorecards, player figures, over summaries, and chronological events derived from persisted balls
- `server/utils/cricketRules.js`: shared legal-delivery, over, strike, innings-end, and run-rate calculations
- `server/utils/ballGenerator.js`: configurable weighted delivery outcomes and commentary text
- `server/websocket/websocketServer.js`: same-HTTP-server `/ws` upgrades, origin/match/sequence validation, read-only subscriptions, per-match connection registry, heartbeat, bounded backpressure, persisted ball replay, and sequence-independent match events
- `server/tests`: unit tests for authentication, authorization, cricket rules, Gemini AI grounding, API health/CORS, simulator retry/idempotency, WebSocket replay/broadcast, race handling, and concurrent clients

## Demo simulator and persistence

Startup requires `MONGODB_URI` and does not listen for HTTP traffic until MongoDB connects, model indexes initialize, the configured administrator is handled, and the demo match is ready. Initial database connection failures are retried. Shutdown stops the simulator, closes WebSocket clients and the HTTP listener, then disconnects Mongoose.

Startup resumes the latest live demo match and its current innings without resetting existing scores. The simulator starts inside the backend process, before any frontend request, only when a demo match is live. Its default interval is 2500 ms and is capped at 3000 ms. Starting a completed demo creates a new unique match record, preserving completed historical data; repeated starts reuse an active demo cycle. The scheduler is process-local; multiple server instances are not coordinated.

The simulator reserves the next sequence from the match's persisted `lastBallSeq`. It first looks for an already-saved ball at that sequence, then creates a delivery only if none exists. The ball's `(matchId, seq)` unique index prevents duplicates. Scoreboard updates advance the innings and match sequence checkpoints only after the ball has been persisted. Only after scoring succeeds does the simulator hand the persisted Ball document to the WebSocket broadcaster. If saving/scoring fails, the scheduler retries without publishing the unprocessed ball; a ball already written to MongoDB is reused. Database errors are logged once per failure streak rather than causing the simulator to spin up additional workers.

The WebSocket server attaches to the existing HTTP server. A subscription is registered before the replay checkpoint and ball pages are read. Persisted balls with `seq > since` are emitted in ascending order in pages of 500; live balls arriving during that work are buffered, sorted, and flushed after replay. Auxiliary chat, prediction, leaderboard, AI commentary, and AI summary events use a separate buffer and never modify ball sequence state. Each client suppresses already-sent ball sequence values. The per-match registry is isolated, while each slow client is independently terminated above its outbound or replay-buffer bound. Ping/pong checks run every 30 seconds; messages from clients are rejected because subscriptions are read-only.

The endpoint accepts `GET /ws?matchId=<id>&since=<seq>`. `matchId` must identify a match and conform to `[A-Za-z0-9_-]{1,100}`; `since` defaults to zero and must be a non-negative safe integer. Browser origins are checked against `CLIENT_URL`. The subscription remains read-only; clients cannot publish server events. Persisted ball events retain sequence replay. Auxiliary match events are scoped to that match and never alter the ball sequence cursor.

Each match simulator is held in a process-local map and cannot be started twice by repeated API calls. The demo runs automatically; administrators can start, pause, and stop a live match through the protected control endpoint. Admin monitoring reads active/inactive user counts, live/total match counts, persisted ball counts, MongoDB state, backend uptime, simulator state, WebSocket connections/send telemetry, and the most recently persisted demo delivery. The user list supports escaped name/email search and validated role/status filters.

## MongoDB data model

### Match

Includes `matchId`, title, teams, venue, `upcoming/live/completed` status, current innings and over, current score, innings limit, batting/bowling teams, toss, timestamps, current legal-ball/run-rate/extra totals, and `lastBallSeq`. The last sequence is a checkpoint, not a replacement for the ball history.

### Ball

Includes match id, innings number, globally increasing match sequence, over and ball position, batter and bowler, batter runs, extras and type, total runs, wicket, wicket type and dismissed batter, legal-delivery flag, commentary, and timestamp. The unique `(matchId, seq)` index makes retries idempotent; `(matchId, innings, seq)` supports innings/history retrieval.

### Innings

Includes match id, innings number, batting/bowling teams, total runs, wickets, legal balls, cricket-formatted overs, run rate, extras, and `not_started/in_progress/completed` status. Strike participants, overs limit, target, and last processed sequence persist the simulator's state across restarts and the transition to the chase.

## Scoring and innings progression

`server/utils/cricketRules.js` is the shared source for score calculation. Only legal deliveries increase `legalBalls`; wides and no-balls add extras but are illegal; byes and leg-byes are extras on legal deliveries. `totalRuns` is batter runs plus extras. Overs are derived from legal balls in `overs.balls` form, not decimal arithmetic. Odd team runs rotate strike, and a completed over applies the end change. Wickets increment the innings wicket count. Ten wickets, the configured overs cap, or reaching the chase target ends the innings. After innings one, the second innings is initialized with the reversed teams and first-innings total plus one as its target.

Outcome weights can be overridden with the JSON `SIMULATOR_OUTCOME_WEIGHTS` environment setting. The default distribution includes dot balls, scoring shots, extras, and wickets. The generator produces internally consistent delivery fields instead of independent random scoreboard totals. Scoring rejects inconsistent run totals and impossible wide/no-ball legality, and only accepts supported dismissals on illegal deliveries.

## API contracts

- `GET /api/health` — retains the `status` field and includes backend uptime and MongoDB connection state
- `GET /api/matches` — `{ "matches": [...] }`, including current match and score state
- `GET /api/matches/:id/balls?since=<seq>&limit=<n>` — `{ "balls": [...] }`, persisted records with `seq > since`, in ascending order; limit defaults to 100 and is capped at 500
- `GET /api/matches/:id/scorecard` — batting/bowling figures and innings totals calculated from persisted balls
- `GET /api/matches/:id/analytics` — Manhattan, innings progression, partnership, fall-of-wickets, and run-rate data calculated from persisted balls; wagon-wheel availability is explicit
- `GET /api/matches/:id/players` — current striker/non-striker, bowler, partnership, target, and required run rate
- `GET /api/matches/:id/overs` — per-over runs, wickets, extras, and delivery outcomes
- `GET /api/matches/:id/timeline` — chronologically ordered scoring, over, innings, and completion events
- `GET /api/matches/history` — completed matches with historical innings totals
- `POST /api/matches/:id/predictions` — authenticated fan submits one over bucket before the first delivery; `bucket` is `0-5`, `6-10`, or `11+`
- `GET /api/matches/:id/predictions` and `GET /api/matches/:id/predictions/me` — authenticated fan match history and current prediction window
- `GET /api/matches/:id/leaderboard?limit=<n>&offset=<n>` — points and accuracy ranking with deterministic ties and name-only public user data
- `GET /api/matches/:id/leaderboard/me` — authenticated fan's rank across the full match standings
- `POST /api/matches/:id/chat` and `GET /api/matches/:id/chat?limit=<n>&before=<id>` — moderated fan messages and paginated recent history
- `GET /ws?matchId=<id>&since=<seq>` — native WebSocket; sends persisted `ball` events after `since`, then ordered live events
- `POST /api/matches/:id/simulate` — admin JWT required; JSON body action is `start`, `pause`, or `stop`; repeated starts are idempotent
- `GET /api/admin/monitoring`, filtered `GET /api/admin/users`, and `PATCH /api/admin/users/:id/status` — admin JWT required
- `POST /api/auth/signup` and `POST /api/auth/login` retain `{ token, user }` responses and set an HttpOnly refresh cookie; login is rate-limited
- `POST /api/auth/refresh` rotates a hashed refresh token in that cookie; `POST /api/auth/logout` revokes the refresh token and increments the access-token version
- `GET /api/auth/me` — bearer access token required

## Authentication and authorization

1. Public signup creates only a `fan` account.
2. The user model hashes passwords before persistence.
3. Login issues a short-lived access JWT and a rotating HttpOnly refresh cookie. Only the refresh-token hash is persisted.
4. Protected calls send `Authorization: Bearer <JWT_TOKEN>`.
5. Authentication middleware validates the JWT, loads an active database user, and checks its revocation version.
6. `/api/matches/:id/simulate` requires authentication and the `admin` role; normal fans receive HTTP 403.
7. Administrators may be provisioned from `ADMIN_EMAIL` and `ADMIN_PASSWORD` at server startup. Both values are required together. An existing fan account is promoted only after its password matches the configured password. Those values must remain in an ignored local environment file.

## Environment and local run

Copy `server/.env.example` to `server/.env` and set `MONGODB_URI` and `JWT_SECRET`; optionally configure admin credentials and demo settings. Never commit secrets.
Use Node.js 22.12+ or 24.x for the documented test workflow; Mongoose 9 requires Node.js 20.19 or later.

From the repository root:

```powershell
npm install
npm install --prefix client
npm install --prefix server
npm run dev
```

The Vite frontend is at `http://localhost:5173`; Express is at `http://localhost:5000`. Run backend tests with `npm test --prefix server`, frontend component tests with `npm test --prefix client`, build the frontend with `npm run build`, and lint it with `npm run lint --prefix client`. Backend unit/in-process tests do not replace a MongoDB-backed integration run.

## Future scope

The match centre exposes prediction, leaderboard, and fan-chat tabs. Predictions are scored only when persisted innings data shows an over completed (or the innings ends); score transitions from `locked` to `scored` atomically so retries cannot award points twice. Wides and no-balls are included using persisted delivery totals. Leaderboard aggregation derives rankings from stored predictions and projects only user ID and display name from the user collection.

Chat POSTs require an authenticated fan, pass text validation and a MongoDB-backed atomic sliding-window rate check, then call Gemini moderation before saving. Only approved messages are saved and broadcast. The structured response must contain a boolean `approved`; missing configuration, exhausted request budget, provider errors, timeouts, or malformed output fail closed with HTTP 503; disallowed content returns HTTP 422. AI commentary, Ask the Match, and innings-summary fact selection use the same official Gemini service and MongoDB-backed daily usage budget. Ball events are broadcast before starting detached commentary generation; generated commentary and summaries are persisted and published as later match events. Ask the Match selects from server-derived fact IDs, and returned answers are the exact corresponding backend text rather than free-form model output.

The simulator and WebSocket registry are process-local; there is no distributed lock or cross-instance pub/sub, so horizontal scaling is not safe yet. Scoreboard and match checkpoints are idempotent but not committed in a multi-document transaction. The concurrent-client test asserts fan-out below one second in the local test environment; it is not a production latency or memory benchmark.

### Scaling to 100,000 fans (design only)

This is a proposed scale-out path, not implemented or validated:

1. Put HTTPS and WebSocket upgrades behind a load balancer and run multiple stateless API/WebSocket instances. Each instance owns only its connected sockets and local backpressure limits.
2. Move simulation to a separately managed worker with a distributed per-match lease and fencing/idempotency checks. Preserve MongoDB as the authoritative persisted ball history and sequence checkpoint.
3. After a ball is persisted and its scoreboard checkpoint advances, publish its match event through Redis Pub/Sub. Every WebSocket instance subscribes and fans the event out only to its local clients. Pub/Sub is transient, so reconnect/replay must continue reading persisted events from MongoDB; it must not be the source of truth.
4. Use Redis-backed shared rate limits and coordination where process-local state is insufficient. Tune MongoDB indexes, projections, cursor pagination, connection pools, and cached current-score reads based on measured query profiles; use replicas only for reads that can tolerate replication lag.
5. Add metrics and limits for per-instance sockets, publish-to-client delay, replay lag, Redis delivery failures, MongoDB query latency, and outbound buffering. Load-test connection establishment, reconnect bursts, slow consumers, failover, and sustained event volume before setting production capacity.

The local in-process WebSocket check delivered one event to 10, 50, 100, and 500 clients with no misses or duplicates. It does not exercise MongoDB, a load balancer, Redis, multiple instances, real network conditions, sustained traffic, or 100,000 concurrent connections.
