import { Router } from 'express'
import {
  followUser,
  getFollowers,
  getFollowing,
  getMyActivity,
  getPublicProfile,
  reportUser,
  unfollowUser,
  updateMyProfile,
  uploadProfileImage,
} from '../controllers/userController.js'
import { requireAuth } from '../middleware/authMiddleware.js'

const router = Router()
router.get('/me/activity', requireAuth, getMyActivity)
router.patch('/me/profile', requireAuth, updateMyProfile)
router.post('/me/avatar', requireAuth, (req, res, next) => {
  req.params.field = 'avatar'
  uploadProfileImage(req, res, next)
})
router.post('/me/cover', requireAuth, (req, res, next) => {
  req.params.field = 'cover'
  uploadProfileImage(req, res, next)
})
router.post('/:id/follow', requireAuth, followUser)
router.delete('/:id/follow', requireAuth, unfollowUser)
router.get('/:id/followers', getFollowers)
router.get('/:id/following', getFollowing)
router.post('/:id/report', requireAuth, reportUser)
router.get('/:username', getPublicProfile)
export default router
