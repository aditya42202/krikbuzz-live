import { Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { Landing } from '../App.jsx'
import Login from '../pages/Login.jsx'
import Signup from '../pages/Signup.jsx'
import Dashboard from '../pages/Dashboard.jsx'
import Profile from '../pages/Profile.jsx'
import LiveMatches from '../pages/LiveMatches.jsx'
import Scorecard from '../pages/Scorecard.jsx'
import Analytics from '../pages/Analytics.jsx'
import MatchHistory from '../pages/MatchHistory.jsx'
import AdminPanel from '../pages/AdminPanel.jsx'
import Notifications from '../pages/Notifications.jsx'
import ProtectedRoute from './ProtectedRoute.jsx'
import AdminRoute from './AdminRoute.jsx'

export default function AppRoutes() {
  const navigate = useNavigate()
  return (
    <Routes>
      <Route path="/" element={<Landing onOpenDashboard={() => navigate('/login')} onJoin={() => navigate('/signup')} />} />
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
      <Route path="/matches" element={<LiveMatches />} />
      <Route path="/scorecard" element={<Scorecard />} />
      <Route path="/analytics" element={<Analytics />} />
      <Route path="/matches/:id/scorecard" element={<Scorecard />} />
      <Route path="/history" element={<MatchHistory />} />
      <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
      <Route path="/profile/:username" element={<Profile />} />
      <Route path="/notifications" element={<ProtectedRoute><Notifications /></ProtectedRoute>} />
      <Route path="/admin" element={<ProtectedRoute><AdminRoute><AdminPanel /></AdminRoute></ProtectedRoute>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
