import mongoose from 'mongoose'
import Ball from '../models/Ball.js'
import Innings from '../models/Innings.js'
import Match from '../models/Match.js'
import User from '../models/User.js'
import Prediction from '../models/Prediction.js'
import ChatMessage from '../models/ChatMessage.js'
import Notification from '../models/Notification.js'
import Report from '../models/Report.js'
import AiUsage from '../models/AiUsage.js'
import { ballSimulator } from '../services/ballSimulator.js'
import { getWebSocketMetrics } from '../websocket/websocketServer.js'

const databaseStates = ['disconnected', 'connected', 'connecting', 'disconnecting']

export async function getAdminMonitoring(req, res, next) {
  try {
    const databaseReady = mongoose.connection.readyState === 1
    const [totalUsers, activeUsers, inactiveUsers, totalMatches, liveMatches, totalBalls, totalPredictions, totalChatMessages, openReports, unreadNotifications, aiUsage, demoMatch] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ isActive: true }),
      User.countDocuments({ isActive: false }),
      Match.countDocuments(),
      Match.countDocuments({ status: 'live' }),
      Ball.countDocuments(),
      databaseReady ? Prediction.countDocuments() : Promise.resolve(0),
      databaseReady ? ChatMessage.countDocuments() : Promise.resolve(0),
      databaseReady ? Report.countDocuments({ status: 'open' }) : Promise.resolve(0),
      databaseReady ? Notification.countDocuments({ read: false }) : Promise.resolve(0),
      databaseReady ? AiUsage.findOne({ day: new Date().toISOString().slice(0, 10) }).lean() : Promise.resolve(null),
      Match.findOne({ matchId: /^demo(?:-|$)/ }).sort({ updatedAt: -1 }).lean(),
    ])
    const [innings, lastBall] = demoMatch
      ? await Promise.all([
          Innings.findOne({ matchId: demoMatch.matchId, inningsNumber: demoMatch.currentInnings }).lean(),
          Ball.findOne({ matchId: demoMatch.matchId }).sort({ seq: -1 }).select({ timestamp: 1, seq: 1 }).lean(),
        ])
      : [null, null]
    const readyState = mongoose.connection.readyState
    res.json({
      statistics: {
        totalUsers,
        activeUsers,
        inactiveUsers,
        totalMatches,
        liveMatches,
        totalBalls,
        totalPredictions,
        totalChatMessages,
        openReports,
        unreadNotifications,
        aiRequests: aiUsage?.requests || 0,
      },
      backend: { status: 'ok', uptimeSeconds: Math.floor(process.uptime()) },
      database: { status: databaseStates[readyState] || 'unknown', readyState },
      websocket: getWebSocketMetrics(),
      demoMatch: demoMatch ? {
        matchId: demoMatch.matchId,
        status: demoMatch.status,
        currentInnings: demoMatch.currentInnings,
      } : null,
      simulator: {
        running: demoMatch ? ballSimulator.isRunning(demoMatch.matchId) : false,
        status: demoMatch?.status || 'unavailable',
      },
      lastGeneratedBall: lastBall ? { sequence: lastBall.seq, timestamp: lastBall.timestamp } : null,
      currentInnings: innings ? {
        runs: innings.totalRuns,
        wickets: innings.wickets,
        overs: innings.overs,
      } : null,
    })
  } catch (error) { next(error) }
}

export async function listAdminUsers(req, res, next) {
  try {
    const rawLimit = Number(req.query.limit ?? 100)
    if (!Number.isSafeInteger(rawLimit) || rawLimit < 1 || rawLimit > 500) {
      return res.status(400).json({ message: 'limit must be an integer between 1 and 500' })
    }
    const { q, role, status } = req.query
    if (q !== undefined && (typeof q !== 'string' || q.length > 100)) {
      return res.status(400).json({ message: 'q must be a search string no longer than 100 characters' })
    }
    if (role !== undefined && !['', 'fan', 'admin'].includes(role)) {
      return res.status(400).json({ message: 'role must be fan or admin' })
    }
    if (status !== undefined && !['', 'active', 'inactive'].includes(status)) {
      return res.status(400).json({ message: 'status must be active or inactive' })
    }
    const filter = {}
    if (role) filter.role = role
    if (status) filter.isActive = status === 'active'
    if (q?.trim()) {
      const escapedQuery = q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      filter.$or = [
        { name: { $regex: escapedQuery, $options: 'i' } },
        { email: { $regex: escapedQuery, $options: 'i' } },
      ]
    }
    const users = await User.find(filter)
      .select('name email role isActive createdAt')
      .sort({ createdAt: -1 })
      .limit(rawLimit)
      .lean()
    res.json({ users: users.map(({ _id, ...user }) => ({ id: _id, ...user })) })
  } catch (error) { next(error) }
}

export async function updateAdminUserStatus(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'User id is invalid' })
    }
    if (String(req.userId) === req.params.id) {
      return res.status(400).json({ message: 'Administrators cannot change their own account status' })
    }
    if (typeof req.body?.isActive !== 'boolean') {
      return res.status(400).json({ message: 'isActive must be a boolean' })
    }
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { $set: { isActive: req.body.isActive } },
      { returnDocument: 'after', runValidators: true },
    ).select('name email role isActive createdAt').lean()
    if (!user) return res.status(404).json({ message: 'User not found' })
    const { _id, ...safeUser } = user
    res.json({ user: { id: _id, ...safeUser } })
  } catch (error) { next(error) }
}

export async function getAdminAnalytics(req, res, next) {
  return getAdminMonitoring(req, res, next)
}

export async function listAdminReports(req, res, next) {
  try {
    const status = req.query.status
    if (status !== undefined && !['', 'open', 'reviewing', 'resolved', 'dismissed'].includes(status)) {
      return res.status(400).json({ message: 'status must be open, reviewing, resolved or dismissed' })
    }
    const filter = status ? { status } : {}
    const reports = await Report.find(filter)
      .populate('reporterId', 'name username')
      .populate('reviewedBy', 'name username')
      .sort({ createdAt: -1 })
      .limit(500)
      .lean()
    res.json({ reports: reports.map(report => ({
      id: report._id,
      reporterId: report.reporterId,
      targetType: report.targetType,
      targetId: report.targetId,
      reason: report.reason,
      status: report.status,
      resolution: report.resolution,
      reviewedBy: report.reviewedBy,
      createdAt: report.createdAt,
      updatedAt: report.updatedAt,
    })) })
  } catch (error) { next(error) }
}

export async function updateAdminReport(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Report id is invalid' })
    const { status, resolution } = req.body || {}
    if (!['open', 'reviewing', 'resolved', 'dismissed'].includes(status)) {
      return res.status(400).json({ message: 'status is invalid' })
    }
    if (resolution !== undefined && (typeof resolution !== 'string' || resolution.length > 500)) {
      return res.status(400).json({ message: 'resolution must be a string no longer than 500 characters' })
    }
    const report = await Report.findByIdAndUpdate(
      req.params.id,
      { $set: { status, ...(resolution !== undefined ? { resolution: resolution.trim() } : {}), reviewedBy: req.userId } },
      { returnDocument: 'after', runValidators: true },
    ).lean()
    if (!report) return res.status(404).json({ message: 'Report not found' })
    res.json({ report: { id: report._id, status: report.status, resolution: report.resolution } })
  } catch (error) { next(error) }
}
