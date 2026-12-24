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
- `client/src/pages/Dashboard.jsx`: live scoreboard, partnership/player figures, persisted over summary, timeline, and scorecard preview
- `client/src/pages/LiveMatches.jsx`: match list based on backend match records
- `client/src/pages/Scorecard.jsx`: historical or current innings scorecards and over delivery details
- `client/src/pages/MatchHistory.jsx`: completed match records and innings summaries
- `client/src/pages/AdminPanel.jsx`: backend monitoring, account status management, and protected simulator controls
- `client/src/App.css`: landing, dashboard, match centre, authentication, and profile styles

The dashboard polls `GET /api/matches` and persisted match analytics every 2.5 seconds. Its ball feed merges by sequence and retains the latest twelve deliveries. It exposes loading skeletons, empty states, and API error/retry feedback. It does not open a WebSocket; Day 3 owns match broadcasting and reconnect replay.

## Backend

- `server/server.js`: environment validation, MongoDB retry lifecycle, index initialization, optional administrator provisioning, demo match bootstrap, HTTP startup after database initialization, and graceful shutdown
- `server/app.js`: Express middleware and route registration
- `server/config/database.js`: Mongoose connection lifecycle
- `server/models/User.js`: accounts and password hashing
- `server/models/Match.js`: match identity, teams, venue, innings/scoreboard state, and simulator sequence checkpoint
- `server/models/Innings.js`: innings score, legal-ball count, run rate, extras, batter strike state, target, and processing checkpoint
- `server/models/Ball.js`: immutable persisted delivery records with unique `(matchId, seq)` index
- `server/controllers/authController.js`: signup, login, logout, and profile behavior
- `server/controllers/matchController.js`: match list, persisted delivery history/analytics, and simulator control
- `server/controllers/adminController.js`: admin-only monitoring and account status management
- `server/routes/authRoutes.js`: authentication endpoints
- `server/routes/healthRoutes.js`: health endpoint
- `server/routes/matchRoutes.js`: public match data and authenticated administrator simulator route
- `server/routes/adminRoutes.js`: authenticated administrator monitoring and user routes
- `server/middleware/authMiddleware.js`: JWT validation and active-user lookup
- `server/middleware/roleMiddleware.js`: role authorization guard
- `server/services/matchService.js`: idempotent demo match and innings initialization
- `server/services/ballSimulator.js`: one process-local scheduler per match, immediate first delivery, bounded tick interval, and retry of pending persisted balls; completed matches stop their scheduler
- `server/services/adminProvisioning.js`: configured administrator creation and credential-verified promotion of an existing account
- `server/services/scoreboardService.js`: idempotent innings and match checkpoint advancement
- `server/services/matchAnalytics.js`: scorecards, player figures, over summaries, and chronological events derived from persisted balls
- `server/utils/cricketRules.js`: shared legal-delivery, over, strike, innings-end, and run-rate calculations
- `server/utils/ballGenerator.js`: configurable weighted delivery outcomes and commentary text
- `server/websocket/websocketServer.js`: connection-only `/ws` foundation; Day 3 broadcasting is not implemented
- `server/tests`: unit tests for authentication validation, authorization, cricket rules, API health/CORS, and simulator retry/idempotency

## Demo simulator and persistence

Startup requires `MONGODB_URI` and does not listen for HTTP traffic until MongoDB connects, model indexes initialize, the configured administrator is handled, and the demo match is ready. Initial database connection failures are retried. Shutdown stops the simulator, closes WebSocket clients and the HTTP listener, then disconnects Mongoose.

Startup resumes the latest live demo match and its current innings without resetting existing scores. The simulator starts inside the backend process, before any frontend request, only when a demo match is live. Its default interval is 2500 ms and is capped at 3000 ms. Starting a completed demo creates a new unique match record, preserving completed historical data; repeated starts reuse an active demo cycle. The scheduler is process-local; multiple server instances are not coordinated.

The simulator reserves the next sequence from the match's persisted `lastBallSeq`. It first looks for an already-saved ball at that sequence, then creates a delivery only if none exists. The ball's `(matchId, seq)` unique index prevents duplicates. Scoreboard updates advance the innings and match sequence checkpoints only after the ball has been persisted. If saving/scoring fails, the scheduler retries; a ball already written to MongoDB is reused. Database errors are logged once per failure streak rather than causing the simulator to spin up additional workers.

Each match simulator is held in a process-local map and cannot be started twice by repeated API calls. The demo runs automatically; administrators can start, pause, and stop a live match through the protected control endpoint. Admin monitoring reads user/match/ball counts, MongoDB state, backend uptime, simulator state, and the most recently persisted demo delivery.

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
- `GET /api/matches/:id/players` — current striker/non-striker, bowler, partnership, target, and required run rate
- `GET /api/matches/:id/overs` — per-over runs, wickets, extras, and delivery outcomes
- `GET /api/matches/:id/timeline` — chronologically ordered scoring, over, innings, and completion events
- `GET /api/matches/history` — completed matches with historical innings totals
- `POST /api/matches/:id/simulate` — admin JWT required; JSON body action is `start`, `pause`, or `stop`; repeated starts are idempotent
- `GET /api/admin/monitoring`, `GET /api/admin/users`, and `PATCH /api/admin/users/:id/status` — admin JWT required
- `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/auth/logout`, and `GET /api/auth/me` retain their existing Day 1 contracts

## Authentication and authorization

1. Public signup creates only a `fan` account.
2. The user model hashes passwords before persistence.
3. Login issues a JWT containing the user id and role.
4. Protected calls send `Authorization: Bearer <JWT_TOKEN>`.
5. Authentication middleware validates the JWT and loads an active database user.
6. `/api/matches/:id/simulate` requires authentication and the `admin` role; normal fans receive HTTP 403.
7. Administrators may be provisioned from `ADMIN_EMAIL` and `ADMIN_PASSWORD` at server startup. Both values are required together. An existing fan account is promoted only after its password matches the configured password. Those values must remain in an ignored local environment file.

## Environment and local run

Copy `.env.example` to `server/.env` and set `MONGODB_URI` and `JWT_SECRET`; optionally configure admin credentials and demo settings. Never commit secrets.

From the repository root:

```powershell
npm install
npm install --prefix client
npm install --prefix server
npm run dev
```

The Vite frontend is at `http://localhost:5173`; Express is at `http://localhost:5000`. Run backend tests with `npm test --prefix server`, build the frontend with `npm run build`, and lint it with `npm run lint --prefix client`. The test suite includes unit/helper tests and in-process health/CORS HTTP tests; it does not replace a MongoDB-backed integration run.

## Future scope

`/ws` remains reserved as a connection-only foundation. This release does not broadcast score updates over WebSockets and does not implement predictions/scoring, leaderboard data, fan chat, AI commentary, or Ask the Match.

The simulator's sequence checkpoints support retry/recovery within the single server process and after restart, but there is no distributed lock for concurrent server instances. Scoreboard and match checkpoints are idempotent but not committed in a multi-document transaction.
