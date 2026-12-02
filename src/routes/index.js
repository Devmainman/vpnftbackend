import { Router } from 'express'
import mongoose from 'mongoose'
import rateLimit from 'express-rate-limit'
import { authenticate } from '../middleware/auth.js'
import * as auth from '../controllers/authController.js'
import * as users from '../controllers/userController.js'
import * as market from '../controllers/marketController.js'
import * as drops from '../controllers/dropController.js'
import * as nfts from '../controllers/nftController.js'
import * as wallet from '../controllers/walletController.js'
import * as admin from '../controllers/adminController.js'

const router = Router()

// Slow down password guessing: 20 attempts per 15 minutes per IP
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many attempts — please wait a few minutes and try again' } })

// Answers even when the database is down, so deployments can be checked quickly
router.get('/health', (req, res) => {
  const db = ['disconnected', 'connected', 'connecting', 'disconnecting'][mongoose.connection.readyState] || 'unknown'
  res.status(db === 'connected' ? 200 : 503).json({ ok: db === 'connected', db, time: new Date().toISOString() })
})

// Auth
router.post('/auth/signup', authLimiter, auth.signup)
router.post('/auth/login', authLimiter, auth.login)
router.get('/auth/me', authenticate, auth.me)

// Signed-in user's own data
router.patch('/users/me', authenticate, users.updateMe)
router.get('/users/me/overview', authenticate, users.myOverview)
router.get('/users/me/nfts', authenticate, users.myNfts)
router.get('/users/me/activity', authenticate, users.myActivity)
router.get('/users/me/watchlist', authenticate, users.myWatchlist)

// Marketplace (dashboard only — every route requires a session)
router.get('/market/meta', authenticate, market.meta)
router.get('/market/nfts', authenticate, market.listNfts)
router.get('/market/nfts/:id', authenticate, market.getNft)
router.post('/market/nfts/:id/buy', authenticate, market.buy)
router.post('/market/nfts/:id/bid', authenticate, market.bid)
router.post('/market/nfts/:id/like', authenticate, market.like)
router.get('/market/collections', authenticate, market.listCollections)
router.get('/market/collections/:slug', authenticate, market.getCollection)
router.get('/market/rankings', authenticate, market.rankings)
router.get('/market/creators', authenticate, market.listCreators)
router.get('/market/creators/:id', authenticate, market.getCreator)
router.post('/market/creators/:id/follow', authenticate, market.follow)

// Drops
router.get('/drops/current', authenticate, drops.currentDrop)
router.post('/drops/current/mint', authenticate, drops.mint)

// Creating and listing your own NFTs
router.post('/nfts', authenticate, nfts.createNft)
router.get('/nfts/:id/image', nfts.getImage)
router.patch('/nfts/:id/listing', authenticate, nfts.updateListing)

// Wallet: deposits, withdrawals, history
router.get('/wallet/summary', authenticate, wallet.summary)
router.get('/wallet/methods', authenticate, wallet.methods)
router.get('/wallet/deposits', authenticate, wallet.myDeposits)
router.post('/wallet/deposits', authenticate, wallet.createDeposit)
router.get('/wallet/withdrawals', authenticate, wallet.myWithdrawals)
router.post('/wallet/withdrawals', authenticate, wallet.createWithdrawal)
router.post('/wallet/withdrawals/:id/cancel', authenticate, wallet.cancelWithdrawal)
router.get('/wallet/transactions', authenticate, wallet.transactions)

// Admin: review deposits/withdrawals and manage deposit addresses
router.use('/admin', authenticate, admin.requireAdmin)
router.get('/admin/stats', admin.stats)
router.get('/admin/deposits', admin.listDeposits)
router.get('/admin/deposits/:id', admin.getDeposit)
router.patch('/admin/deposits/:id', admin.reviewDeposit)
router.get('/admin/withdrawals', admin.listWithdrawals)
router.patch('/admin/withdrawals/:id', admin.reviewWithdrawal)
router.get('/admin/payment-methods', admin.listMethods)
router.post('/admin/payment-methods', admin.createMethod)
router.patch('/admin/payment-methods/:id', admin.updateMethod)
router.delete('/admin/payment-methods/:id', admin.deleteMethod)

export default router
