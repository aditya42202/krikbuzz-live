import { useState } from 'react'
import { Eye, EyeOff, LockKeyhole, Mail, UserRound } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import ErrorMessage from '../components/common/ErrorMessage.jsx'
import Loader from '../components/common/Loader.jsx'
import { authService } from '../services/authService.js'

export default function Signup() {
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [visible, setVisible] = useState(false)
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({ name: '', email: '', password: '', confirmPassword: '' })
  const navigate = useNavigate()

  const submit = async event => {
    event.preventDefault()
    setError('')
    setNotice('')
    if (form.name.trim().length < 2) return setError('Please enter your full name.')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) return setError('Please enter a valid email address.')
    if (form.password.length < 8) return setError('Password must be at least 8 characters.')
    if (form.password !== form.confirmPassword) return setError('Passwords do not match.')
    setLoading(true)
    try {
      await authService.signup({ name: form.name, email: form.email, password: form.password })
      setNotice('Account created. Redirecting to login...')
      setTimeout(() => navigate('/login', { replace: true }), 900)
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to create your account. Try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="auth-page">
      <Link className="auth-brand" to="/" aria-label="Krikbuzz Live home"><span className="logo-mark"><span /></span><b>Krikbuzz Live</b></Link>
      <aside className="auth-visual" aria-label="Krikbuzz introduction">
        <div className="auth-visual-copy">
          <span>JOIN THE FAN NETWORK</span>
          <h2>Cricket feels<br />better together.</h2>
          <p>Create your profile and be ready for live matches, predictions and fan conversations.</p>
        </div>
      </aside>
      <section className="auth-form-side">
      <div className="auth-card">
        <div className="auth-heading"><span>JOIN THE COMMUNITY</span><h1>Create your account</h1><p>Start with a fan account and explore Krikbuzz Live.</p></div>
        <form onSubmit={submit} noValidate>
          <ErrorMessage message={error} />
          {notice && <div className="success-message" role="status">{notice}</div>}
          <label>Full name<div className="auth-field"><UserRound size={17} /><input aria-label="Full name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Your name" autoComplete="name" /></div></label>
          <label>Email<div className="auth-field"><Mail size={17} /><input aria-label="Email" type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" autoComplete="email" /></div></label>
          <label>Password<div className="auth-field"><LockKeyhole size={17} /><input aria-label="Password" type={visible ? 'text' : 'password'} value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} placeholder="At least 8 characters" autoComplete="new-password" /><button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? 'Hide password' : 'Show password'}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
          <label>Confirm password<div className="auth-field"><LockKeyhole size={17} /><input aria-label="Confirm password" type={visible ? 'text' : 'password'} value={form.confirmPassword} onChange={e => setForm({ ...form, confirmPassword: e.target.value })} placeholder="Repeat your password" autoComplete="new-password" /></div></label>
          <button className="primary-button auth-submit" type="submit" disabled={loading}>{loading ? <><Loader label="Creating account" /> Creating account...</> : 'Create fan account'}</button>
        </form>
        <p className="auth-switch">Already have an account? <Link to="/login">Log in</Link></p>
      </div>
      </section>
    </main>
  )
}
