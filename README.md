# Krikbuzz Live

Krikbuzz Live is a React and Express cricket match centre. Day 1 provides fan signup and login, JWT sessions, protected routes, and administrator authorization. Day 2 adds persisted match/innings/ball data, a demo simulator, scoring APIs, and the live scoreboard. Day 3 adds native `ws` match subscriptions, persisted-ball broadcasts, ordered replay on reconnect, and dashboard connection status.

Day 4 adds over predictions, prediction scoring, a match leaderboard, and moderated fan chat. Day 5 adds asynchronous Gemini ball commentary, a persisted innings-summary selector, and authenticated Ask the Match grounded in database-derived scorecard facts.

## Technology

- Frontend: React, Vite, React Router, Axios, Lucide React
- Backend: Node.js, Express, MongoDB, Mongoose, JWT, bcryptjs, `ws`
- AI: Google Gemini API, accessed only by the backend through its official `generateContent` endpoint
- Backend tests: Node's built-in test runner

## Installation

From PowerShell:

```powershell
cd D:\krikbuzz-live
npm install
npm install --prefix client
npm install --prefix server
Copy-Item server\.env.example server\.env
Copy-Item client\.env.example client\.env
```

For the documented test workflow, use Node.js 22.12+ or 24.x (verified with Node.js 24.3.0); Mongoose 9 itself requires Node.js 20.19 or later.

Set local values in `server\.env`. `JWT_SECRET` and `MONGODB_URI` are required for the API to start. The API does not listen until MongoDB is connected and required indexes and demo data are initialized. Initial MongoDB connection failures are retried. Do not commit `server\.env` or real credentials.

`GEMINI_API_KEY` is required for live Gemini features; the match simulator and non-AI match APIs can run without it. `VITE_API_URL` is a frontend build-time setting that should point to the deployed API origin; the WebSocket client derives `wss://` when that URL uses HTTPS. Production must also set `CLIENT_URL` to the exact frontend origin(s) and configure MongoDB network access and credentials.

For a cross-origin Vercel/Render deployment, set `VITE_API_URL=https://<render-api-host>` on the Vercel build and set `NODE_ENV=production` plus `CLIENT_URL=https://<vercel-host>` on Render. The backend uses `Secure; SameSite=None` refresh cookies in production, so both browser endpoints must use HTTPS.

For this deployment, use these exact environment variables:

- Vercel: `VITE_API_URL=https://krikbuzz-live-5gwy.onrender.com`
- Render: `CLIENT_URL=https://krikbuzz-live-eight-rho.vercel.app,http://localhost:5173`
- Render: `NODE_ENV=production`

After changing Vercel environment variables, trigger a new deployment. The `VITE_API_URL` value is compiled into the Vite bundle, so a redeployment is required.

## Configuration

| Variable | Default | Description |
|---|---|---|
| `PORT` | `5000` | API port |
| `NODE_ENV` | — | Runtime environment |
| `MONGODB_URI` | — | MongoDB connection string |
| `MONGODB_MAX_POOL_SIZE` | `10` | MongoDB client connection-pool size |
| `JWT_SECRET` | — | Required signing secret |
| `JWT_EXPIRES_IN` | `15m` | Access token lifetime |
| `CLIENT_URL` | `http://localhost:5173` | Explicit allowed browser origin(s), comma-separated when needed |
| `ADMIN_EMAIL` | — | Optional startup-provisioned administrator email; configure with `ADMIN_PASSWORD` |
| `ADMIN_PASSWORD` | — | Optional administrator password, 8–72 UTF-8 bytes; an existing fan is promoted only after this password matches |
| `SIMULATOR_INTERVAL_MS` | `2500` | Demo tick interval; values above 3000 ms are capped at 3000 |
| `SIMULATOR_OUTCOME_WEIGHTS` | Built-in cricket outcome weights | Optional JSON object overriding dot, single, double, triple, four, six, wide, noBall, bye, legBye, and wicket weights |
| `DEMO_TOTAL_OVERS` | `20` | Innings length, from 1 to 50 overs |
| `DEMO_TEAM_A` | `India` | Demo match team A |
| `DEMO_TEAM_B` | `Australia` | Demo match team B |
| `DEMO_VENUE` | `Krikbuzz Demo Ground` | Demo match venue |
| `AI_PROVIDER` | `gemini` | Only `gemini` is supported |
| `GEMINI_API_KEY` | — | Server-side Google Gemini API key for moderation, commentary, summaries, and Ask the Match disambiguation |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Gemini model name |
| `AI_DAILY_REQUEST_LIMIT` | `100` | Shared per-UTC-day request budget stored in MongoDB; set at or below the quota available to the Google project |
| `CRICKET_API_BASE_URL` | — | Provider-independent cricket API base URL; set this to synchronize official matches |
| `CRICKET_API_KEY` | — | Optional bearer key sent to the configured cricket provider |
| `CHAT_MODERATION_API_KEY` | — | Optional legacy fallback for `GEMINI_API_KEY`; do not duplicate the key |
| `CHAT_MODERATION_MODEL` | — | Optional legacy model fallback for `GEMINI_MODEL` |
| `CHAT_MODERATION_URL` | — | Optional Gemini OpenAI-compatible legacy endpoint |

The backend calls Google's official `generateContent` REST API at `generativelanguage.googleapis.com`; it does not use an OpenAI-compatible endpoint or another AI provider. Configure one `GEMINI_API_KEY` on the server. Chat moderation is fail-closed: missing configuration, request-budget exhaustion, provider errors, timeouts, or malformed responses prevent messages from being saved and return HTTP 503. Rejected messages return HTTP 422 and are neither stored nor broadcast. Gemini's free-tier limits depend on model, region, account, and may change; choose `AI_DAILY_REQUEST_LIMIT` to fit the currently available Google quota. The app does not switch models or providers when the limit is reached.

Example weights override:

```text
SIMULATOR_OUTCOME_WEIGHTS={"dot":0.32,"single":0.28,"double":0.13,"triple":0.02,"four":0.1,"six":0.04,"wide":0.04,"noBall":0.025,"bye":0.015,"legBye":0.015,"wicket":0.015}
```

The match is created with `matchId=demo` when MongoDB becomes available. A live demo simulator starts independently of any browser session, persists each delivery, and retries a persisted-but-unscored delivery at the same sequence after a database error. Simulator coordination is process-local; multiple server instances are not made safe by a distributed lock.

## Run

From the repository root:

```powershell
npm run dev
```

Or start the processes separately:

```powershell
npm run server
npm run client
```

The API listens at `http://localhost:5000`; Vite serves the frontend at `http://localhost:5173`.

## API

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/api/health` | Public | Returns backend uptime and MongoDB connection status |
| POST | `/api/auth/signup` | Public | Create a FAN account |
| POST | `/api/auth/login` | Public | Authenticate and receive a JWT |
| POST | `/api/auth/refresh` | HttpOnly refresh cookie | Rotate the refresh token and issue a new access token |
| POST | `/api/auth/logout` | Bearer token | Revoke refresh token and invalidate issued access tokens |
| GET | `/api/auth/me` | Bearer token | Restore or retrieve the authenticated user |
| GET | `/api/matches` | Public | Return available matches and current score data |
| GET | `/api/matches/:id/balls?since=<seq>&limit=<n>` | Public | Return persisted balls with greater sequence numbers, ascending; `limit` defaults to 100 and is capped at 500 |
| GET | `/api/matches/:id/scorecard` | Public | Build innings batting/bowling tables and totals from persisted balls |
| GET | `/api/matches/:id/analytics` | Public | Build Manhattan, innings worm, partnership, fall-of-wickets, and run-rate data from persisted balls |
| GET | `/api/matches/:id/players` | Public | Return current batter, bowler, partnership, target, and required-rate data |
| GET | `/api/matches/:id/overs` | Public | Return persisted delivery summaries grouped by innings and over |
| GET | `/api/matches/:id/timeline` | Public | Return chronological boundary, wicket, over, innings, and match events |
| GET | `/api/matches/:id/ai` | Public | Return persisted AI commentary and innings-summary status/highlights |
| POST | `/api/matches/:id/ask` | Authenticated | Ask a match-statistics question (3–300 characters; 5 requests per user per minute) |
| GET | `/api/matches/history` | Public | Return completed matches and innings summaries without replacing historical records |
| POST | `/api/matches/:id/predictions` | Fan | Submit one prediction (`innings`, zero-based `over`, `bucket`: `0-5`, `6-10`, or `11+`) before the over starts |
| GET | `/api/matches/:id/predictions` | Fan | Return the authenticated fan's match prediction history |
| GET | `/api/matches/:id/predictions/me` | Fan | Return the current prediction window, lock state, current pick, and recent picks |
| GET | `/api/matches/:id/leaderboard?limit=<1..100>&offset=<n>` | Public | Return deterministic points ranking without private account fields |
| GET | `/api/matches/:id/leaderboard/me` | Fan | Return the authenticated fan's match rank, including outside the first leaderboard page |
| POST | `/api/matches/:id/chat` | Fan | Submit a moderated chat message (maximum 500 characters); server enforces five messages per rolling 10 seconds |
| GET | `/api/matches/:id/chat?limit=<1..100>&before=<messageId>` | Fan | Return recent chat messages with an older-page cursor |
| POST | `/api/matches/:id/simulate` | Admin | Start, pause, or stop a match simulator with `{"action":"start"}`, `{"action":"pause"}`, or `{"action":"stop"}` |
| POST | `/api/matches/sync` | Admin | Synchronize official matches from `CRICKET_API_BASE_URL`; demo matches remain separate |
| GET | `/api/admin/monitoring` | Admin | Return live account/match/ball counts, database/backend/simulator/WebSocket status, and last saved demo delivery |
| GET | `/api/admin/users?limit=<n>&q=<text>&role=<fan|admin>&status=<active|inactive>` | Admin | Search/filter safe account records for user management |
| PATCH | `/api/admin/users/:id/status` | Admin | Enable or disable an account; administrators cannot disable their own account |
| GET | `/api/users/:username` | Public | Return a public fan profile and prediction statistics |
| PATCH | `/api/users/me/profile` | Authenticated | Update profile, privacy, bio, favourites, and shareable username |
| POST | `/api/users/me/avatar` | Authenticated | Set a validated avatar HTTP(S) or image data URL |
| POST | `/api/users/me/cover` | Authenticated | Set a validated cover HTTP(S) or image data URL |
| POST | `/api/users/:id/follow` | Authenticated | Follow a fan |
| DELETE | `/api/users/:id/follow` | Authenticated | Unfollow a fan |
| GET | `/api/users/:id/followers` | Public | Return follower accounts |
| GET | `/api/users/:id/following` | Public | Return followed accounts |
| GET | `/api/users/me/activity` | Authenticated | Return the user's public activity history |
| GET | `/api/notifications` | Authenticated | Return notification history |
| PATCH | `/api/notifications/:id/read` | Authenticated | Mark a notification read |
| GET | `/api/matches/:id/scorecard` | Public | Return the persisted batting and bowling scorecard |
| GET | `/api/matches/:id/analytics` | Public | Return persisted match analytics |
| GET | `/api/admin/analytics` | Admin | Return live platform analytics |
| GET | `/api/admin/reports` | Admin | Return account/message/match reports |
| PATCH | `/api/admin/reports/:id` | Admin | Review or resolve a report |

Prediction submission example: `POST /api/matches/demo/predictions` with `{"innings":1,"over":5,"bucket":"6-10"}`. The response includes the persisted pick and its `locked` status; `points` is assigned only after that over completes. `GET /predictions/me` reports `isOpen`, `currentInnings`, `upcomingOver`, the current pick, and recent picks. Chat submission uses `{"text":"What a fantastic over!"}`; accepted messages return the persisted `id`, `userId`, display `name`, `text`, and `createdAt`. Chat history returns `{ "messages": [], "nextCursor": null }`.

The balls endpoint responds with `{ "balls": [...] }`. Each entry includes `seq`, `innings`, `overNumber`, `ballNumber`, batter/bowler, batter runs, extras, total runs, wicket details, legality, commentary, and timestamp. `since` defaults to `0` and must be a non-negative integer. `limit` must be an integer from 1 to 500; clients can continue from the last returned sequence.

The AI overview retains the most recent 12 delivery commentary states and each innings' summary state. Commentary status can be `pending`, `generating`, `generated`, `failed`, or `unavailable` for older deliveries that predate AI. A completed innings receives exactly three persisted, evidence-backed highlights when at least three distinct highlights can be derived; otherwise its summary is `unavailable`. Ask the Match accepts `{"question":"Who is the highest scorer?"}` and returns `{ "answer": "..." }`. When a question maps to one server-derived verified fact, the backend answers directly; Gemini is only needed to select among multiple verified candidates. Unsupported categories and facts absent from stored records receive explicit unavailable responses. The backend returns no free-form model answer that could add unverified statistics.

Signup and login retain the `{ "token": "...", "user": { "id": "...", "name": "...", "email": "...", "role": "fan" } }` response and also set an HttpOnly, SameSite=Strict refresh cookie. Access tokens default to a 15-minute lifetime; refresh tokens are random, stored only as hashes, rotated on refresh, and expire after 30 days. Logout increments the user's token version, invalidating previously issued access tokens, and clears the refresh cookie. The browser retries an expired authorized request after a successful refresh. Password hashes and refresh-token data are excluded from user responses.

The simulator control endpoint requires `Authorization: Bearer <admin JWT>`. Starting a simulator that is already running is idempotent. The demo simulator starts automatically; this endpoint is not required for it.

Starting a completed demo match creates a new unique match record. Completed match balls and scorecards remain available through the match history endpoints. Repeated start requests reuse an already-active demo cycle.

The web app provides `/matches`, `/scorecard`, `/analytics`, `/matches/:id/scorecard`, `/history`, and an administrator-only `/admin` panel. The dashboard and landing page display match figures loaded from API responses; scorecard statistics and event summaries are calculated from the persisted delivery records.

## WebSocket match feed

The HTTP server hosts the native WebSocket endpoint `ws://localhost:5000/ws` (use `wss://` behind HTTPS). Connect with a match ID and optional last-processed sequence:

```text
ws://localhost:5000/ws?matchId=demo&since=100
```

`matchId` must identify an existing match and contain only letters, digits, `_`, or `-` (up to 100 characters). `since` defaults to `0` and must be a non-negative safe integer. Browser `Origin` headers must match an origin in `CLIENT_URL`. Match reads are public, like the existing match APIs; WebSocket subscriptions are read-only and client messages are rejected.

Ball frames retain their persisted sequence format:

```json
{
  "type": "ball",
  "seq": 101,
  "matchId": "demo",
  "timestamp": "2026-01-15T12:00:00.000Z",
  "innings": 1,
  "overNumber": 10,
  "ballNumber": 2,
  "runs": 4,
  "totalRuns": 4,
  "wicket": false,
  "commentary": "Four runs!"
}
```

The simulator publishes only after MongoDB persistence and scoreboard processing succeed. On connection the server registers the subscriber before reading the match checkpoint, replays persisted balls after `since` in ascending sequence pages, buffers concurrent live events, then flushes them in sequence order. Auxiliary `chat`, `prediction_locked`, `prediction_result`, and `leaderboard_update` events are match-scoped and do not have or modify a ball sequence number. Only server code can publish trusted events. Slow clients are disconnected when their send buffer or replay buffer exceeds its bound; periodic ping/pong closes stale connections. Dashboard clients reconnect with exponential backoff (500 ms initial delay, capped at 15 seconds) and resume at the last processed ball sequence.

Other frames are match-scoped live updates and are not part of ball replay; the AI commentary `seq` identifies its related persisted ball but does not advance replay state:

```json
{ "type": "chat", "matchId": "demo", "message": { "id": "...", "userId": "...", "name": "Fan", "text": "Great match!", "createdAt": "..." } }
{ "type": "prediction_locked", "matchId": "demo", "innings": 1, "over": 0 }
{ "type": "prediction_result", "matchId": "demo", "innings": 1, "over": 0, "actualRuns": 8 }
{ "type": "leaderboard_update", "matchId": "demo", "leaderboard": [] }
{ "type": "ai_commentary", "matchId": "demo", "seq": 101, "innings": 1, "overNumber": 10, "ballNumber": 2, "commentary": "Four runs from the delivery.", "status": "generated" }
{ "type": "ai_summary", "matchId": "demo", "innings": 1, "highlights": ["... three verified highlights ..."] }
```

Predictions cannot be edited or duplicated. The unique database index on `(userId, matchId, innings, over)` rejects duplicate picks. An over starts at its first persisted delivery; total runs for scoring sum each delivery's `totalRuns` (including wides and no-balls). Exact bucket matches earn 10 points, an adjacent bucket earns 3, and a non-adjacent bucket earns 0. Points are written once with a compare-and-set status transition after the over ends. Leaderboard ties are broken by exact predictions, then correct predictions, then stable user ID order. Accuracy uses completed predictions.

Chat moderation, commentary, and summary highlight selection use the official Gemini service. Ask the Match answers directly from a single verified fact when possible, using Gemini only to disambiguate multiple candidates. MongoDB stores each user's recent moderation-approved message timestamps atomically, so the five-message rolling 10-second chat limit survives refreshes and server restarts. AI request usage is counted atomically per UTC day in MongoDB; bounded retries, a request timeout, a shared budget, and a question-response cache help limit excess requests. The live ball is broadcast immediately after persistence and scoreboard processing; AI generation runs separately and publishes a later `ai_commentary` or `ai_summary` event. A Gemini failure does not interrupt scoring or ball delivery. AI commentary and summary states are persisted with their delivery/innings.

## Cricket scoring

- Each match has two innings; deliveries receive a unique, increasing match-wide sequence.
- Legal balls advance the innings ball count; wides and no-balls do not. Byes and leg-byes are legal deliveries.
- Team total is batter runs plus extras. Extras are tracked separately and included once in the total.
- Overs use legal balls (`legalBalls / 6`); the sixth legal ball changes ends.
- Odd total runs rotate the strike; the over-end rotation is applied after delivery runs.
- Wickets increment the innings wicket count. Illegal-delivery dismissals are restricted to supported types. An innings ends at ten wickets, the configured overs limit, or (in the chase) when the target is reached.
- Run rate is total runs divided by legal overs. With no legal balls it is zero.

Cricket arithmetic lives in `server/utils/cricketRules.js`; varied but weighted delivery outcomes are generated in `server/utils/ballGenerator.js`.

## Test and verify

```powershell
npm test --prefix server
npm test --prefix client
npm run build
npm run lint --prefix client
```

Backend tests exercise authentication, refresh rotation/logout invalidation, login throttling, role guards, scoring rules, persisted-ball analytics, simulator retry/idempotency, predictions, moderation, AI grounding, and WebSocket validation, broadcast, replay, race handling, and concurrent fan-out. Frontend tests exercise hook connection states, AI and other sequence-isolated events, reconnect and cleanup, and match-centre views. MongoDB-backed integration tests still require a dedicated test database.

With the API running and MongoDB configured:

```powershell
curl.exe http://localhost:5000/api/health
curl.exe http://localhost:5000/api/matches
curl.exe "http://localhost:5000/api/matches/demo/balls?since=0"
```

Sign in as an administrator to control the simulator. The dashboard initializes from the public match and ball APIs, then applies WebSocket events without a page reload. It refreshes REST data every 30 seconds for fallback and derived analytics, and shows the actual WebSocket state.

## Known limitations

- The simulator uses a process-local scheduler and is intended for a single API instance. No distributed lock or cross-instance coordination is implemented.
- Login throttling is process-local. Deployments with multiple API instances need a shared rate-limit store.
- Scoring state is persisted in MongoDB with idempotent sequence checkpoints, but multi-document writes are not wrapped in a MongoDB transaction.
- WebSocket broadcasting and replay are process-local. The simulator is designed for one API instance; horizontal deployments need shared coordination and pub/sub before scaling.
- Password reset delivery is not implemented because no trusted email delivery provider is configured.
- Analytics charts and partnerships are derived from persisted balls; the wagon wheel explicitly remains unavailable because shot directions are not recorded. A local in-process WebSocket fan-out check delivered one event to 10, 50, 100, and 500 clients with no misses or duplicates; it does not model MongoDB, real network conditions, sustained traffic, or production latency. 100,000 concurrent fans have not been tested.
- Database-backed runtime checks require a configured MongoDB test or development deployment; they were not run as part of the local test suite.
- Gemini output selection and commentary depend on Google API availability and the configured shared daily request budget; existing historical balls without AI status remain marked unavailable and are not backfilled automatically.

For a 100,000-fan deployment, see the **Scaling to 100,000 fans** design in [ARCHITECTURE.md](./ARCHITECTURE.md). It is a proposed architecture, not an implemented or load-tested capability.
