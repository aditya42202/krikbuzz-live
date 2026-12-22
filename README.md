# Krikbuzz Live

Krikbuzz Live is a cricket match centre with a product vision of live ball-by-ball scores, real-time updates, AI commentary, match predictions, leaderboards, and fan chat. The current application is built with React and Express and provides the public experience, authenticated dashboard shell, MongoDB user accounts, JWT sessions, password security, role middleware, and a foundation for native WebSockets. Match features that need future backend data are presented as placeholders.

## Features

- Premium public landing page
- Fan signup and login
- JWT Bearer authentication
- Password hashing with bcryptjs
- Protected dashboard and profile routes
- FAN and ADMIN role support
- MongoDB/Mongoose user persistence
- Native WebSocket server foundation at `/ws`
- Responsive dark sports interface
- Clean placeholders for match features that require future backend data

## Technology Stack

### Frontend

- React
- Vite
- React Router
- Axios
- Lucide React

### Backend

- Node.js
- Express
- MongoDB
- Mongoose
- JSON Web Tokens
- bcryptjs
- Native WebSocket (`ws`)

## Installation

```powershell
cd D:\krikbuzz-live
npm install
npm install --prefix client
npm install --prefix server
```

## Environment Configuration

Copy `.env.example` to `.env` and provide real local values.

```text
PORT=5000
NODE_ENV=development
MONGODB_URI=
JWT_SECRET=
JWT_EXPIRES_IN=1d
CLIENT_URL=http://localhost:5173
ADMIN_EMAIL=
ADMIN_PASSWORD=
```

`JWT_SECRET` is required. `MONGODB_URI` must point to MongoDB Atlas or a local MongoDB instance. Public signup always creates a `fan` account. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` only for secure startup provisioning. Never commit a real `.env` file or credentials.

## Development Commands

```powershell
npm run dev
npm run client
npm run server
npm run build
```

The frontend runs at `http://localhost:5173`; the API runs at `http://localhost:5000`.

## API Endpoints

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/api/health` | Public | API health check |
| POST | `/api/auth/signup` | Public | Create a FAN account |
| POST | `/api/auth/login` | Public | Authenticate and receive a JWT |
| POST | `/api/auth/logout` | Bearer token | Log out the current client session |
| GET | `/api/auth/me` | Bearer token | Restore or retrieve the authenticated user |

Example authenticated header:

```text
Authorization: Bearer <JWT_TOKEN>
```

## Build and API Verification

```powershell
npm run build
curl http://localhost:5000/api/health
```
