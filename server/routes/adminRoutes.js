import { Router } from 'express'
import {
  getAdminAnalytics,
  getAdminMonitoring,
  listAdminReports,
  listAdminUsers,
  updateAdminReport,
  updateAdminUserStatus,
} from '../controllers/adminController.js'
import { requireAuth } from '../middleware/authMiddleware.js'
import { requireRole } from '../middleware/roleMiddleware.js'

const router = Router()
router.get('/monitoring', requireAuth, requireRole('admin'), getAdminMonitoring)
router.get('/users', requireAuth, requireRole('admin'), listAdminUsers)
router.patch('/users/:id/status', requireAuth, requireRole('admin'), updateAdminUserStatus)
router.get('/analytics', requireAuth, requireRole('admin'), getAdminAnalytics)
router.get('/reports', requireAuth, requireRole('admin'), listAdminReports)
router.patch('/reports/:id', requireAuth, requireRole('admin'), updateAdminReport)
export default router
