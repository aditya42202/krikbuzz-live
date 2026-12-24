# Krikbuzz Live

Krikbuzz Live is a React and Express cricket match centre. Day 1 provides the public landing page, fan signup and login, JWT sessions, MongoDB user persistence, protected routes, and administrator role authorization. Day 2 adds persisted match/innings/ball data, an automatically running demo match simulator, scoring APIs, and a polled live scoreboard.

The existing `/ws` endpoint remains a connection-only foundation. Ball broadcasting, predictions, chat, leaderboards, and AI features are intentionally not implemented in Day 2.

## Technology

- Frontend: React, Vite, React Router, Axios, Lucide React
- Backend: Node.js, Express, MongoDB, Mongoose, JWT, bcryptjs, `ws`
- Backend tests: Node's built-in test runner

## Installation

From PowerShell:

```powershell
cd D:\krikbuzz-live
npm install
npm install --prefix client
npm install --prefix server
Copy-Item .env.example server\.env
```

Set local values in `server\.env`. `JWT_SECRET` and `MONGODB_URI` are required for the API to start. The API does not listen until MongoDB is connected and required indexes and demo data are initialized. Initial MongoDB connection failures are retried. Do not commit `server\.env` or real credentials.

## Configuration

| Variable | Default | Description |
|---|---|---|
| `PORT` | `5000` | API port |
| `NODE_ENV` | — | Runtime environment |
| `MONGODB_URI` | — | MongoDB connection string |
| `JWT_SECRET` | — | Required signing secret |
| `JWT_EXPIRES_IN` | `1d` | Access token lifetime |
| `CLIENT_URL` | `http://localhost:5173` | Explicit allowed browser origin(s), comma-separated when needed |
| `ADMIN_EMAIL` | — | Optional startup-provisioned administrator email; configure with `ADMIN_PASSWORD` |
| `ADMIN_PASSWORD` | — | Optional administrator password, 8–72 UTF-8 bytes; an existing fan is promoted only after this password matches |
| `SIMULATOR_INTERVAL_MS` | `2500` | Demo tick interval; values above 3000 ms are capped at 3000 |
| `SIMULATOR_OUTCOME_WEIGHTS` | Built-in cricket outcome weights | Optional JSON object overriding dot, single, double, triple, four, six, wide, noBall, bye, legBye, and wicket weights |
| `DEMO_TOTAL_OVERS` | `20` | Innings length, from 1 to 50 overs |
| `DEMO_TEAM_A` | `India` | Demo match team A |
| `DEMO_TEAM_B` | `Australia` | Demo match team B |
| `DEMO_VENUE` | `Krikbuzz Demo Ground` | Demo match venue |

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
| POST | `/api/auth/logout` | Bearer token | Clear the current client session (JWTs are otherwise stateless until expiry) |
| GET | `/api/auth/me` | Bearer token | Restore or retrieve the authenticated user |
| GET | `/api/matches` | Public | Return available matches and current score data |
| GET | `/api/matches/:id/balls?since=<seq>&limit=<n>` | Public | Return persisted balls with greater sequence numbers, ascending; `limit` defaults to 100 and is capped at 500 |
| GET | `/api/matches/:id/scorecard` | Public | Build innings batting/bowling tables and totals from persisted balls |
| GET | `/api/matches/:id/players` | Public | Return current batter, bowler, partnership, target, and required-rate data |
| GET | `/api/matches/:id/overs` | Public | Return persisted delivery summaries grouped by innings and over |
| GET | `/api/matches/:id/timeline` | Public | Return chronological boundary, wicket, over, innings, and match events |
| GET | `/api/matches/history` | Public | Return completed matches and innings summaries without replacing historical records |
| POST | `/api/matches/:id/simulate` | Admin | Start, pause, or stop a match simulator with `{"action":"start"}`, `{"action":"pause"}`, or `{"action":"stop"}` |
| GET | `/api/admin/monitoring` | Admin | Return live account/match/ball counts, database/backend/simulator status, and last saved demo delivery |
| GET | `/api/admin/users?limit=<n>` | Admin | Return safe account records for user management |
| PATCH | `/api/admin/users/:id/status` | Admin | Enable or disable an account; administrators cannot disable their own account |

The balls endpoint responds with `{ "balls": [...] }`. Each entry includes `seq`, `innings`, `overNumber`, `ballNumber`, batter/bowler, batter runs, extras, total runs, wicket details, legality, commentary, and timestamp. `since` defaults to `0` and must be a non-negative integer. `limit` must be an integer from 1 to 500; clients can continue from the last returned sequence.

Signup and login return `{ "token": "...", "user": { "id": "...", "name": "...", "email": "...", "role": "fan" } }` for public-created fan accounts. Password hashes are excluded. Session restoration uses `GET /api/auth/me`; an invalid or expired authorized request clears the client token and React session state.

The simulator control endpoint requires `Authorization: Bearer <admin JWT>`. Starting a simulator that is already running is idempotent. The demo simulator starts automatically; this endpoint is not required for it.

Starting a completed demo match creates a new unique match record. Completed match balls and scorecards remain available through the match history endpoints. Repeated start requests reuse an already-active demo cycle.

The web app provides `/matches`, `/scorecard`, `/matches/:id/scorecard`, `/history`, and an administrator-only `/admin` panel. The dashboard and landing page display match figures loaded from API responses; scorecard statistics and event summaries are calculated from the persisted delivery records.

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
npm run build
npm run lint --prefix client
```

The backend tests exercise authentication, role guards, scoring rules, persisted-ball analytics, simulator retry/idempotency, and health/CORS HTTP behavior. MongoDB-backed integration tests still require a dedicated test database.

With the API running and MongoDB configured:

```powershell
curl.exe http://localhost:5000/api/health
curl.exe http://localhost:5000/api/matches
curl.exe "http://localhost:5000/api/matches/demo/balls?since=0"
```

Sign in as an administrator to control the simulator. The match dashboard polls the public match and ball APIs every 2.5 seconds and shows loading, empty, and error states without substituting fabricated score values.

## Known limitations

- The simulator uses a process-local scheduler and is intended for a single API instance. No distributed lock or cross-instance coordination is implemented.
- Scoring state is persisted in MongoDB with idempotent sequence checkpoints, but multi-document writes are not wrapped in a MongoDB transaction.
- `/ws` only confirms connection; live broadcasting and reconnect replay are deferred.
- Predictions, leaderboard data, fan chat, and AI commentary are not implemented.
- The frontend has no automated component/browser test suite yet.
