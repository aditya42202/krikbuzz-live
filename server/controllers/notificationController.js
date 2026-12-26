import mongoose from 'mongoose'
import Notification from '../models/Notification.js'

export async function getNotifications(req, res, next) {
  try {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30))
    const notifications = await Notification.find({ userId: req.userId }).sort({ createdAt: -1 }).limit(limit).lean()
    res.json({ notifications })
  } catch (error) { next(error) }
}

export async function markNotificationRead(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Notification id is invalid' })
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      { $set: { read: true } },
      { returnDocument: 'after' },
    ).lean()
    if (!notification) return res.status(404).json({ message: 'Notification not found' })
    res.json({ notification })
  } catch (error) { next(error) }
}
