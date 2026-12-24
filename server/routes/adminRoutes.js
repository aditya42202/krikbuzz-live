import { Router } from 'express'
import { getAdminMonitoring, listAdminUsers, updateAdminUserStatus } from '../controllers/adminController.js'
import { requireAuth } from '../middleware/authMiddleware.js'
import { requireRole } from '../middleware/roleMiddleware.js'

const router = Router()
router.get('/monitoring', requireAuth, requireRole('admin'), getAdminMonitoring)
router.get('/users', requireAuth, requireRole('admin'), listAdminUsers)
router.patch('/users/:id/status', requireAuth, requireRole('admin'), updateAdminUserStatus)
export default router
