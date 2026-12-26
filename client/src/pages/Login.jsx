import { useState } from 'react'
import { Eye, EyeOff, LockKeyhole, Mail } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import ErrorMessage from '../components/common/ErrorMessage.jsx'
import Loader from '../components/common/Loader.jsx'
import useAuth from '../hooks/useAuth.js'
import { authService } from '../services/authService.js'

export default function Login() {
  const [error, setError] = useState('')
  const [visible, setVisible] = useState(false)
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({ email: '', password: '' })
  const { login } = useAuth()
  const navigate = useNavigate()

  const submit = async event => {
    event.preventDefault()
    setError('')
    if (!form.email || !form.password) return setError('Email and password are required.')
    setLoading(true)
    try {
      const data = await authService.login(form)
      localStorage.setItem('krikbuzz-token', data.token)
      login(data.user)
      navigate('/dashboard', { replace: true })
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to log in. Check your connection and try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="auth-page">
      <Link className="auth-brand" to="/" aria-label="Krikbuzz Live home"><span className="logo-mark"><span /></span><b>Krikbuzz Live</b></Link>
      <aside className="auth-visual" aria-label="Krikbuzz introduction">
        <div className="auth-visual-copy">
          <span>THE MATCHDAY NETWORK</span>
          <h2>Every ball.<br />Every fan.<br />Connected.</h2>
          <p>Follow live cricket, sharpen your match instincts and join the conversation.</p>
        </div>
      </aside>
      <section className="auth-form-side">
      <div className="auth-card">
        <div className="auth-heading"><span>WELCOME BACK</span><h1>Log in to Krikbuzz</h1><p>Continue to your cricket match centre.</p></div>
        <form onSubmit={submit} noValidate>
          <ErrorMessage message={error} />
          <label>Email<div className="auth-field"><Mail size={17} /><input aria-label="Email" type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" autoComplete="email" /></div></label>
          <label>Password<div className="auth-field"><LockKeyhole size={17} /><input aria-label="Password" type={visible ? 'text' : 'password'} value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} placeholder="Enter your password" autoComplete="current-password" /><button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? 'Hide password' : 'Show password'}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
          <div className="auth-options"><label><input type="checkbox" /> Remember me</label><span>Secure sign-in</span></div>
          <button className="primary-button auth-submit" type="submit" disabled={loading}>{loading ? <><Loader label="Signing in" /> Signing in...</> : 'Log in'}</button>
        </form>
        <p className="auth-switch">New to Krikbuzz? <Link to="/signup">Create an account</Link></p>
      </div>
      </section>
    </main>
  )
}
