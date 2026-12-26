import { useEffect, useState } from 'react'
import { ArrowLeft, LogOut, Mail, ShieldCheck, UserRound } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import useAuth from '../hooks/useAuth.js'
import { userService } from '../services/userService.js'

export default function Profile() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { username } = useParams()
  const [profile, setProfile] = useState(null)
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const initials = user?.name?.split(' ').map(part => part[0]).join('').slice(0, 2).toUpperCase()

  useEffect(() => {
    let active = true
    async function loadProfile() {
      setError('')
      try {
        if (username) {
          const data = await userService.publicProfile(username)
          if (active) setProfile(data.profile)
        } else if (user) {
          setProfile({
            id: user.id,
            username: user.username,
            name: user.name,
            avatar: user.avatar,
            coverPhoto: user.coverPhoto,
            bio: user.bio,
            location: user.location,
            favouriteTeam: user.favouriteTeam,
            favouritePlayer: user.favouritePlayer,
            isProfilePublic: user.isProfilePublic,
          })
        }
      } catch (requestError) {
        if (active) setError(requestError.response?.data?.message || 'Unable to load this profile.')
      }
    }
    void loadProfile()
    return () => { active = false }
  }, [username, user])

  const signOut = async () => {
    await logout()
    navigate('/', { replace: true })
  }

  return (
    <main className="profile-page">
      <section className="profile-card">
        <Link className="profile-back" to="/dashboard"><ArrowLeft size={16} /> Back to dashboard</Link>
        {error && <p className="feature-error-text" role="alert">{error}</p>}
        {!profile ? <p role="status">Loading profile…</p> : (
        <>
        {profile.coverPhoto && <img className="profile-cover" src={profile.coverPhoto} alt="" />}
        <div className="profile-identity"><span>{profile.avatar ? <img src={profile.avatar} alt="" /> : initials}</span><div><h1>{profile.name}</h1><p>@{profile.username} · {profile.location || 'Location not set'}</p></div></div>
        <div className="profile-details">
          <div><UserRound size={18} /><span><small>Favourite team</small><strong>{profile.favouriteTeam || 'Not set'}</strong></span></div>
          <div><Mail size={18} /><span><small>Favourite player</small><strong>{profile.favouritePlayer || 'Not set'}</strong></span></div>
          <div><ShieldCheck size={18} /><span><small>Bio</small><strong>{profile.bio || 'No bio added'}</strong></span></div>
        </div>
        {!username && (
          <>
            <button className="outline-button" type="button" onClick={() => setEditing(value => !value)}>{editing ? 'Cancel editing' : 'Edit profile'}</button>
            {editing && (
              <form className="profile-edit-form" onSubmit={async event => {
                event.preventDefault()
                setSaving(true)
                setError('')
                try {
                  const data = new FormData(event.currentTarget)
                  const updated = await userService.updateProfile({
                    name: data.get('name'),
                    username: data.get('username'),
                    bio: data.get('bio'),
                    location: data.get('location'),
                    favouriteTeam: data.get('favouriteTeam'),
                    favouritePlayer: data.get('favouritePlayer'),
                    avatar: data.get('avatar'),
                    coverPhoto: data.get('coverPhoto'),
                    isProfilePublic: data.get('isProfilePublic') === 'on',
                  })
                  setProfile(previous => ({ ...previous, ...updated.user }))
                  setEditing(false)
                } catch (requestError) {
                  setError(requestError.response?.data?.message || 'Unable to update profile.')
                } finally {
                  setSaving(false)
                }
              }}>
                <label>Display name<input name="name" defaultValue={profile.name} required minLength={2} maxLength={80} /></label>
                <label>Username<input name="username" defaultValue={profile.username} required pattern="[a-zA-Z0-9_.-]{3,30}" /></label>
                <label>Avatar URL<input name="avatar" type="url" defaultValue={profile.avatar || ''} /></label>
                <label>Cover URL<input name="coverPhoto" type="url" defaultValue={profile.coverPhoto || ''} /></label>
                <label>Bio<textarea name="bio" maxLength={500} defaultValue={profile.bio || ''} /></label>
                <label>Location<input name="location" maxLength={100} defaultValue={profile.location || ''} /></label>
                <label>Favourite team<input name="favouriteTeam" maxLength={100} defaultValue={profile.favouriteTeam || ''} /></label>
                <label>Favourite player<input name="favouritePlayer" maxLength={100} defaultValue={profile.favouritePlayer || ''} /></label>
                <label><input name="isProfilePublic" type="checkbox" defaultChecked={profile.isProfilePublic !== false} /> Public profile</label>
                <button className="primary-button" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save profile'}</button>
              </form>
            )}
            <button className="outline-button profile-logout" type="button" onClick={signOut}><LogOut size={16} /> Log out</button>
          </>
        )}
        </>
        )}
      </section>
    </main>
  )
}
