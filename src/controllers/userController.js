import Nft from '../models/Nft.js'
import Activity from '../models/Activity.js'
import Creator from '../models/Creator.js'
import { asyncHandler, badRequest, round } from '../utils/http.js'

// PATCH /api/users/me  { displayName?, bio?, walletAddress?, notify? }
export const updateMe = asyncHandler(async (req, res) => {
  const u = req.user
  const { displayName, bio, walletAddress, notify } = req.body

  if (displayName !== undefined) {
    if (typeof displayName !== 'string' || displayName.trim().length > 32) throw badRequest('Display name must be 32 characters or fewer')
    u.displayName = displayName.trim()
  }
  if (bio !== undefined) {
    if (typeof bio !== 'string' || bio.trim().length > 240) throw badRequest('Bio must be 240 characters or fewer')
    u.bio = bio.trim()
  }
  if (walletAddress !== undefined) {
    const w = String(walletAddress).trim()
    if (w && !/^0x[a-fA-F0-9]{40}$/.test(w)) throw badRequest('Wallet address must look like 0x followed by 40 hex characters')
    u.walletAddress = w
  }
  if (notify && typeof notify === 'object') {
    for (const k of ['sales', 'bids', 'drops', 'newsletter']) if (typeof notify[k] === 'boolean') u.notify[k] = notify[k]
  }
  await u.save()
  res.json({ user: u.toPublic() })
})

// GET /api/users/me/nfts
export const myNfts = asyncHandler(async (req, res) => {
  const items = await Nft.find({ owner: req.user._id }).sort({ updatedAt: -1 })
  res.json({ items: items.map((n) => n.toPublic(req.user)) })
})

// GET /api/users/me/activity?kind=Bought
export const myActivity = asyncHandler(async (req, res) => {
  const filter = { user: req.user._id }
  if (req.query.kind) filter.kind = String(req.query.kind)
  const items = await Activity.find(filter).sort({ createdAt: -1 }).limit(200)
  res.json({ items: items.map((a) => a.toPublic()) })
})

// GET /api/users/me/watchlist
export const myWatchlist = asyncHandler(async (req, res) => {
  const [liked, creators] = await Promise.all([
    Nft.find({ _id: { $in: req.user.likes } }),
    Creator.find({ key: { $in: req.user.following } }),
  ])
  res.json({ items: liked.map((n) => n.toPublic(req.user)), creators: creators.map((c) => c.toPublic()) })
})

// GET /api/users/me/overview — dashboard headline numbers
export const myOverview = asyncHandler(async (req, res) => {
  const [owned, recent, spentAgg, openBids] = await Promise.all([
    Nft.find({ owner: req.user._id }).select('price'),
    Activity.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(6),
    Activity.aggregate([
      { $match: { user: req.user._id, kind: { $in: ['Bought', 'Minted'] } } },
      { $group: { _id: null, total: { $sum: '$price' } } },
    ]),
    Nft.countDocuments({ highestBidder: req.user._id, status: 'auction' }),
  ])
  const value = owned.reduce((s, n) => s + (n.price || 0), 0)
  res.json({
    portfolioValue: round(value),
    spent: round(spentAgg[0]?.total || 0),
    itemsOwned: owned.length,
    openBids,
    balance: round(req.user.balance),
    recentActivity: recent.map((a) => a.toPublic()),
  })
})
