import mongoose from 'mongoose'
import Activity from '../models/Activity.js'
import Follow from '../models/Follow.js'
import Notification from '../models/Notification.js'
import Prediction from '../models/Prediction.js'
import Report from '../models/Report.js'
import User from '../models/User.js'

function publicProfile(user, counts = {}) {
  return {
    id: user._id.toString(),
    username: user.username,
    name: user.name,
    avatar: user.avatar || '',
    coverPhoto: user.coverPhoto || '',
    bio: user.bio || '',
    location: user.location || '',
    favouriteTeam: user.favouriteTeam || '',
    favouritePlayer: user.favouritePlayer || '',
    isProfilePublic: user.isProfilePublic !== false,
    createdAt: user.createdAt,
    followersCount: counts.followersCount || 0,
    followingCount: counts.followingCount || 0,
  }
}

function safeImageUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) return ''
  if (!value) return ''
  try {
    const url = new URL(value)
    if (!['http:', 'https:', 'data:'].includes(url.protocol)) return ''
    if (url.protocol === 'data:' && !/^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(value)) return ''
    return value
  } catch {
    return ''
  }
}

export async function getPublicProfile(req, res, next) {
  try {
    const username = req.params.username.toLowerCase()
    const user = await User.findOne({ username, isActive: true }).lean()
    if (!user) return res.status(404).json({ message: 'Profile not found' })
    if (!user.isProfilePublic) return res.status(403).json({ message: 'This profile is private' })
    const [followersCount, followingCount, predictions] = await Promise.all([
      Follow.countDocuments({ followingId: user._id, relationship: 'follow' }),
      Follow.countDocuments({ followerId: user._id, relationship: 'follow' }),
      Prediction.aggregate([
        { $match: { userId: user._id, status: 'scored' } },
        { $group: { _id: null, total: { $sum: 1 }, earned: { $sum: '$points' }, correct: { $sum: { $cond: [{ $gt: ['$points', 0] }, 1, 0] } } } },
      ]),
    ])
    const predictionStats = predictions[0] || { total: 0, earned: 0, correct: 0 }
    res.json({
      profile: publicProfile(user, { followersCount, followingCount }),
      predictionStats: {
        totalPredictions: predictionStats.total,
        points: predictionStats.earned,
        accuracy: predictionStats.total ? Math.round((predictionStats.correct / predictionStats.total) * 100) : 0,
      },
    })
  } catch (error) { next(error) }
}

export async function updateMyProfile(req, res, next) {
  try {
    const allowed = ['name', 'username', 'avatar', 'coverPhoto', 'bio', 'location', 'favouriteTeam', 'favouritePlayer', 'isProfilePublic']
    const update = {}
    for (const key of allowed) {
      if (req.body && Object.prototype.hasOwnProperty.call(req.body, key)) update[key] = req.body[key]
    }
    if (Object.prototype.hasOwnProperty.call(update, 'name')) {
      if (typeof update.name !== 'string' || update.name.trim().length < 2 || update.name.trim().length > 80) {
        return res.status(400).json({ message: 'Name must be between 2 and 80 characters' })
      }
      update.name = update.name.trim()
    }
    if (Object.prototype.hasOwnProperty.call(update, 'username')) {
      if (typeof update.username !== 'string') return res.status(400).json({ message: 'Username must be a string' })
      update.username = update.username.trim().toLowerCase()
      if (!/^[a-z0-9_.-]{3,30}$/.test(update.username)) return res.status(400).json({ message: 'Username must be 3 to 30 valid characters' })
      const duplicate = await User.findOne({ username: update.username, _id: { $ne: req.userId } }).select('_id').lean()
      if (duplicate) return res.status(409).json({ message: 'Username already in use' })
    }
    for (const key of ['bio', 'location', 'favouriteTeam', 'favouritePlayer']) {
      if (Object.prototype.hasOwnProperty.call(update, key)) {
        if (typeof update[key] !== 'string') return res.status(400).json({ message: `${key} must be a string` })
        update[key] = update[key].trim()
        const limit = key === 'bio' ? 500 : 100
        if (update[key].length > limit) return res.status(400).json({ message: `${key} must be no longer than ${limit} characters` })
      }
    }
    for (const key of ['avatar', 'coverPhoto']) {
      if (Object.prototype.hasOwnProperty.call(update, key)) {
        update[key] = safeImageUrl(update[key])
        if (!update[key] && req.body[key]) return res.status(400).json({ message: `${key} must be an HTTP(S) or valid image data URL` })
      }
    }
    if (Object.prototype.hasOwnProperty.call(update, 'isProfilePublic') && typeof update.isProfilePublic !== 'boolean') {
      return res.status(400).json({ message: 'isProfilePublic must be a boolean' })
    }
    const user = await User.findByIdAndUpdate(req.userId, { $set: update }, { returnDocument: 'after', runValidators: true })
    await Activity.create({ userId: req.userId, type: 'profile_updated', text: 'Updated their profile', visibility: 'public' })
    res.json({ user: {
      id: user._id.toString(), name: user.name, username: user.username, email: user.email, role: user.role,
      avatar: user.avatar, coverPhoto: user.coverPhoto, bio: user.bio, location: user.location,
      favouriteTeam: user.favouriteTeam, favouritePlayer: user.favouritePlayer,
      isProfilePublic: user.isProfilePublic,
    } })
  } catch (error) { next(error) }
}

export async function uploadProfileImage(req, res, next) {
  try {
    const field = req.params.field
    const value = req.body?.[field === 'avatar' ? 'avatar' : 'coverPhoto']
      || req.body?.url
    const imageUrl = safeImageUrl(value)
    if (!imageUrl) return res.status(400).json({ message: 'A valid HTTP(S) or base64 image URL is required' })
    const update = field === 'avatar' ? { avatar: imageUrl } : { coverPhoto: imageUrl }
    const user = await User.findByIdAndUpdate(req.userId, { $set: update }, { returnDocument: 'after' })
    res.json({ [field === 'avatar' ? 'avatar' : 'cover']: imageUrl, user: {
      id: user._id.toString(), name: user.name, username: user.username, avatar: user.avatar, coverPhoto: user.coverPhoto,
    } })
  } catch (error) { next(error) }
}

export async function followUser(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id) || String(req.userId) === req.params.id) {
      return res.status(400).json({ message: 'Invalid follow target' })
    }
    const target = await User.findById(req.params.id).select('name isActive').lean()
    if (!target || !target.isActive) return res.status(404).json({ message: 'User not found' })
    await Follow.findOneAndUpdate(
      { followerId: req.userId, followingId: target._id },
      { $set: { relationship: 'follow' } },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true, runValidators: true },
    )
    await Promise.all([
      Activity.create({ userId: req.userId, type: 'follow', text: `Started following ${target.name}`, metadata: { followingId: target._id }, visibility: 'public' }),
      Notification.create({ userId: target._id, type: 'follow', title: 'New follower', message: `${req.user.name} started following you`, link: `/profile/${req.user.username}` }),
    ])
    res.status(201).json({ followed: true })
  } catch (error) { next(error) }
}

export async function unfollowUser(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid user id' })
    await Follow.deleteOne({ followerId: req.userId, followingId: req.params.id, relationship: 'follow' })
    res.json({ followed: false })
  } catch (error) { next(error) }
}

export async function getFollowers(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid user id' })
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20))
    const rows = await Follow.find({ followingId: req.params.id, relationship: 'follow' })
      .populate('followerId', 'name username avatar')
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean()
    res.json({ followers: rows.map(row => row.followerId).filter(Boolean) })
  } catch (error) { next(error) }
}

export async function getFollowing(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid user id' })
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20))
    const rows = await Follow.find({ followerId: req.params.id, relationship: 'follow' })
      .populate('followingId', 'name username avatar')
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean()
    res.json({ following: rows.map(row => row.followingId).filter(Boolean) })
  } catch (error) { next(error) }
}

export async function getMyActivity(req, res, next) {
  try {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30))
    const activities = await Activity.find({ userId: req.userId, visibility: 'public' }).sort({ createdAt: -1 }).limit(limit).lean()
    res.json({ activities })
  } catch (error) { next(error) }
}

export async function reportUser(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid user id' })
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : ''
    if (!reason || reason.length > 500) return res.status(400).json({ message: 'Reason is required and must be no longer than 500 characters' })
    const report = await Report.create({ reporterId: req.userId, targetType: 'user', targetId: req.params.id, reason })
    res.status(201).json({ report: { id: report._id, status: report.status } })
  } catch (error) { next(error) }
}
