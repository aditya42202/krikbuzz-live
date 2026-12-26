import { Router } from 'express'
import { login, logout, me, refresh, signup } from '../controllers/authController.js'
import { requireAuth } from '../middleware/authMiddleware.js'
import { loginRateLimit } from '../middleware/loginRateLimit.js'

const router = Router()
router.post('/signup', signup)
router.post('/login', loginRateLimit, login)
router.post('/refresh', refresh)
router.post('/logout', requireAuth, logout)
router.get('/me', requireAuth, me)
export default router
