import { useEffect, useState } from 'react'
import FeaturePage from '../components/layout/FeaturePage.jsx'
import { notificationService } from '../services/notificationService.js'

export default function Notifications() {
  const [notifications, setNotifications] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    notificationService.list()
      .then(data => { if (active) setNotifications(data.notifications || []) })
      .catch(requestError => { if (active) setError(requestError.response?.data?.message || 'Unable to load notifications.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const markRead = async notification => {
    try {
      await notificationService.markRead(notification._id)
      setNotifications(previous => previous.map(item => item._id === notification._id ? { ...item, read: true } : item))
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to update notification.')
    }
  }

  return (
    <FeaturePage title="Notifications">
      {error && <p className="feature-error-text" role="alert">{error}</p>}
      {loading ? <div className="feature-skeleton">Loading notifications…</div> : (
        <section className="feature-card notification-list">
          {notifications.length === 0 ? <p>No notifications yet.</p> : notifications.map(notification => (
            <article className={notification.read ? 'notification-read' : 'notification-unread'} key={notification._id}>
              <div><h2>{notification.title}</h2><p>{notification.message}</p><small>{new Date(notification.createdAt).toLocaleString()}</small></div>
              {!notification.read && <button type="button" onClick={() => markRead(notification)}>Mark read</button>}
            </article>
          ))}
        </section>
      )}
    </FeaturePage>
  )
}
