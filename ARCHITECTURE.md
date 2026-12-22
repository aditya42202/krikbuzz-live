npm run dev
npm run build
npm run client
npm run server# Krikbuzz Live Architecture

## Frontend Structure

- `client/src/pages`: public and authenticated screens
- `client/src/components/layout`: navigation and shared layout components
- `client/src/components/common`: reusable UI controls and feedback components
- `client/src/context/AuthContext.jsx`: session state and restoration
- `client/src/hooks/useAuth.js`: authentication context hook
- `client/src/routes`: protected and administrator route guards
- `client/src/services`: Axios API client and authentication service
- `client/src/App.css`: landing, dashboard, auth, and profile styles

React Router owns public and protected page routing. `ProtectedRoute` restores or requires a valid session. `AdminRoute` checks the authenticated role before rendering administrator-only UI.

## Backend Structure

- `server/server.js`: HTTP server startup and secure administrator provisioning
- `server/app.js`: Express middleware and route registration
- `server/config/database.js`: Mongoose connection lifecycle
- `server/models/User.js`: account schema and password hashing
- `server/controllers/authController.js`: signup, login, logout, and profile behavior
- `server/routes/authRoutes.js`: authentication endpoint routes
- `server/routes/healthRoutes.js`: health endpoint
- `server/middleware/authMiddleware.js`: JWT validation and active-user lookup
- `server/middleware/roleMiddleware.js`: role authorization guard
- `server/websocket/websocketServer.js`: same-server `/ws` foundation

## Authentication Flow

1. Public signup creates a user with role `fan`.
2. The model hashes the password before persistence.
3. Login verifies the normalized email and bcrypt password comparison.
4. The server signs a JWT containing the user ID and role.
5. The client stores the JWT and user response locally.
6. Protected requests send `Authorization: Bearer <JWT>`.
7. Auth middleware validates the token and loads an active database user.
8. `/api/auth/me` restores the frontend session.
9. Logout clears the client session; the stateless token expires according to `JWT_EXPIRES_IN`.

## Database Schema

The `users` collection stores `name`, lowercase normalized `email`, bcrypt `password`, `role` (`fan` or `admin`), `avatar`, `isActive`, `createdAt`, and `updatedAt`. Email is unique. Password fields are excluded from normal query results and JSON output.

## Role Authorization

Public signup cannot assign an administrator role. A privileged role is provisioned only through server startup environment configuration. `requireAuth` returns HTTP 401 for missing, invalid, or expired credentials. `requireRole('admin')` returns HTTP 403 when an authenticated user lacks the required role.

The role middleware is ready for the future `POST /api/matches/:id/simulate` route, but no simulator endpoint is implemented.

## WebSocket Foundation

The `ws` server attaches to the same Node HTTP server and reserves `/ws`. A connection currently receives a connection status message only. Match ball data and simulation are not implemented.
