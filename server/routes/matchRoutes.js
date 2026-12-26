import { Router } from 'express'
import {
  controlSimulator,
  getMatchBalls,
  getMatchAnalytics,
  getMatchHistory,
  getMatchOverSummaries,
  getMatchPlayerStatistics,
  getMatchScorecard,
  getMatchTimeline,
  getMatches,
} from '../controllers/matchController.js'
import {
  getChatMessages,
  getMatchLeaderboard,
  getMyMatchLeaderboardRank,
  getMyPredictions,
  listPredictions,
  postChatMessage,
  postPrediction,
} from '../controllers/fanMatchController.js'
import { askAboutMatch, getMatchAI } from '../controllers/aiMatchController.js'
import { requireAuth } from '../middleware/authMiddleware.js'
import { requireRole } from '../middleware/roleMiddleware.js'
import { CricketDataProvider } from '../services/cricketDataProvider.js'

const router = Router()
router.get('/', getMatches)
router.post('/sync', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const provider = new CricketDataProvider()
    const result = await provider.sync()
    res.json({ synced: result.count, matches: result.matches })
  } catch (error) { next(error) }
})
router.get('/history', getMatchHistory)
router.get('/:id/scorecard', getMatchScorecard)
router.get('/:id/analytics', getMatchAnalytics)
router.get('/:id/players', getMatchPlayerStatistics)
router.get('/:id/overs', getMatchOverSummaries)
router.get('/:id/timeline', getMatchTimeline)
router.get('/:id/balls', getMatchBalls)
router.get('/:id/ai', getMatchAI)
router.post('/:id/ask', requireAuth, askAboutMatch)
router.post('/:id/predictions', requireAuth, requireRole('fan'), postPrediction)
router.get('/:id/predictions', requireAuth, requireRole('fan'), listPredictions)
router.get('/:id/predictions/me', requireAuth, requireRole('fan'), getMyPredictions)
router.get('/:id/leaderboard/me', requireAuth, requireRole('fan'), getMyMatchLeaderboardRank)
router.get('/:id/leaderboard', getMatchLeaderboard)
router.post('/:id/chat', requireAuth, requireRole('fan'), postChatMessage)
router.get('/:id/chat', requireAuth, requireRole('fan'), getChatMessages)
router.post('/:id/simulate', requireAuth, requireRole('admin'), controlSimulator)
export default router
