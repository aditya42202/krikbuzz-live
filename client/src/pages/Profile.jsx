import { ArrowLeft, LogOut, Mail, ShieldCheck, UserRound } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import useAuth from '../hooks/useAuth.js'

export default function Profile() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const initials = user?.name?.split(' ').map(part => part[0]).join('').slice(0, 2).toUpperCase()

  const signOut = async () => {
    await logout()
    navigate('/', { replace: true })
  }

  return (
    <main className="profile-page">
      <section className="profile-card">
        <Link className="profile-back" to="/dashboard"><ArrowLeft size={16} /> Back to dashboard</Link>
        <div className="profile-identity"><span>{initials}</span><div><h1>{user?.name}</h1><p>{user?.role === 'admin' ? 'Administrator account' : 'Fan account'}</p></div></div>
        <div className="profile-details">
          <div><UserRound size={18} /><span><small>Full name</small><strong>{user?.name}</strong></span></div>
          <div><Mail size={18} /><span><small>Email</small><strong>{user?.email}</strong></span></div>
          <div><ShieldCheck size={18} /><span><small>Account role</small><strong>{user?.role?.toUpperCase()}</strong></span></div>
        </div>
        <button className="outline-button profile-logout" type="button" onClick={signOut}><LogOut size={16} /> Log out</button>
      </section>
    </main>
  )
}
