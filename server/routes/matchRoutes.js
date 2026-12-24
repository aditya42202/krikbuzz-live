import { Router } from 'express'
import {
  controlSimulator,
  getMatchBalls,
  getMatchHistory,
  getMatchOverSummaries,
  getMatchPlayerStatistics,
  getMatchScorecard,
  getMatchTimeline,
  getMatches,
} from '../controllers/matchController.js'
import { requireAuth } from '../middleware/authMiddleware.js'
import { requireRole } from '../middleware/roleMiddleware.js'

const router = Router()
router.get('/', getMatches)
router.get('/history', getMatchHistory)
router.get('/:id/scorecard', getMatchScorecard)
router.get('/:id/players', getMatchPlayerStatistics)
router.get('/:id/overs', getMatchOverSummaries)
router.get('/:id/timeline', getMatchTimeline)
router.get('/:id/balls', getMatchBalls)
router.post('/:id/simulate', requireAuth, requireRole('admin'), controlSimulator)
export default router
