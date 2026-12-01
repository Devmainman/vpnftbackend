import mongoose from 'mongoose'
import Nft from '../models/Nft.js'
import Collection from '../models/Collection.js'
import Creator from '../models/Creator.js'
import User from '../models/User.js'
import Activity from '../models/Activity.js'
import { rankCollections, trendFor, CATEGORIES, CHAINS } from '../seed/catalog.js'
import { asyncHandler, badRequest, conflict, notFound, round } from '../utils/http.js'
import { record } from '../utils/ledger.js'

const SORTS = {
  recent: { listedAt: -1 },
  low: { price: 1 },
  high: { price: -1 },
  liked: { likes: -1 },
  ending: { endsAt: 1 },
}

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// GET /api/market/meta — filter options
export const meta = asyncHandler(async (req, res) => {
  res.json({ categories: CATEGORIES, chains: CHAINS })
})

// GET /api/market/nfts?q&status&category&collection&min&max&sort&limit
export const listNfts = asyncHandler(async (req, res) => {
  const { q, status, category, collection, min, max, sort = 'recent', limit } = req.query
  const filter = { status: { $ne: 'unlisted' } }
  if (status && status !== 'all') filter.status = String(status)
  if (category) filter.category = { $in: String(category).split(',') }
  if (collection) filter.collectionSlug = { $in: String(collection).split(',') }
  if (q) {
    const rx = new RegExp(escapeRegex(String(q).trim()), 'i')
    filter.$or = [{ name: rx }, { collectionName: rx }]
  }
  const price = {}
  if (min !== undefined && min !== '' && !Number.isNaN(+min)) price.$gte = +min
  if (max !== undefined && max !== '' && !Number.isNaN(+max)) price.$lte = +max
  if (Object.keys(price).length) filter.price = price
  if (sort === 'ending') filter.status = 'auction'

  const items = await Nft.find(filter)
    .sort(SORTS[sort] || SORTS.recent)
    .limit(Math.min(Number(limit) || 120, 200))
  res.json({ items: items.map((n) => n.toPublic(req.user)), total: items.length })
})

// GET /api/market/nfts/:id
export const getNft = asyncHandler(async (req, res) => {
  const nft = await Nft.findById(req.params.id).select('+image')
  if (!nft) throw notFound('Item not found')
  const [collection, creator, ownerUser, creatorUser, more, activity] = await Promise.all([
    nft.collectionSlug ? Collection.findOne({ slug: nft.collectionSlug }) : null,
    nft.creatorKey ? Creator.findOne({ key: nft.creatorKey }) : null,
    nft.owner ? User.findById(nft.owner).select('username displayName avatarSeed') : null,
    nft.creatorUser ? User.findById(nft.creatorUser).select('username displayName avatarSeed') : null,
    nft.collectionSlug ? Nft.find({ collectionSlug: nft.collectionSlug, _id: { $ne: nft._id }, status: { $ne: 'unlisted' } }).limit(4) : [],
    Activity.find({ nft: nft._id }).sort({ createdAt: -1 }).limit(10),
  ])
  const ownerKeyCreator = !nft.owner && nft.ownerKey ? await Creator.findOne({ key: nft.ownerKey }) : null
  const person = (u) => u && { name: u.displayName || u.username, seed: u.avatarSeed, kind: 'pfp', isUser: true }
  const fromCreator = (c) => c && { id: c.key, name: c.name, seed: c.seed, verified: c.verified, kind: 'pfp' }

  res.json({
    item: nft.toPublic(req.user),
    collection: collection?.toPublic() || null,
    creator: fromCreator(creator) || person(creatorUser),
    owner: person(ownerUser) || fromCreator(ownerKeyCreator),
    more: more.map((n) => n.toPublic(req.user)),
    activity: activity.map((a) => ({ kind: a.kind, price: a.price, at: a.createdAt.getTime() })),
  })
})

// GET /api/market/collections
export const listCollections = asyncHandler(async (req, res) => {
  const items = await Collection.find().sort({ volume: -1 })
  res.json({ items: items.map((c) => c.toPublic()) })
})

// GET /api/market/collections/:slug
export const getCollection = asyncHandler(async (req, res) => {
  const c = await Collection.findOne({ slug: req.params.slug })
  if (!c) throw notFound('Collection not found')
  const [creator, items] = await Promise.all([
    Creator.findOne({ key: c.creatorKey }),
    Nft.find({ collectionSlug: c.slug, status: { $ne: 'unlisted' } }).sort({ listedAt: -1 }),
  ])
  res.json({ collection: c.toPublic(), creator: creator?.toPublic() || null, items: items.map((n) => n.toPublic(req.user)) })
})

// GET /api/market/rankings?window=24h&category&chain
export const rankings = asyncHandler(async (req, res) => {
  const window = ['1h', '6h', '24h', '7d'].includes(req.query.window) ? req.query.window : '24h'
  const cols = (await Collection.find()).map((c) => c.toPublic())
  let rows = rankCollections(cols, window)
  if (req.query.category && req.query.category !== 'All') rows = rows.filter((c) => c.category === req.query.category)
  if (req.query.chain && req.query.chain !== 'All') rows = rows.filter((c) => c.chain === req.query.chain)
  res.json({
    window,
    items: rows.map((c) => ({ ...c, trend: trendFor(c.seed, c.change >= 0) })),
    totals: {
      volume: round(rows.reduce((s, c) => s + c.windowVolume, 0), 1),
      up: rows.filter((c) => c.change >= 0).length,
      owners: rows.reduce((s, c) => s + c.owners, 0),
      count: rows.length,
    },
  })
})

// GET /api/market/creators
export const listCreators = asyncHandler(async (req, res) => {
  const items = await Creator.find().sort({ volume: -1 })
  res.json({ items: items.map((c) => c.toPublic()) })
})

// GET /api/market/creators/:id
export const getCreator = asyncHandler(async (req, res) => {
  const c = await Creator.findOne({ key: req.params.id })
  if (!c) throw notFound('Creator not found')
  const [collections, items] = await Promise.all([
    Collection.find({ creatorKey: c.key }),
    Nft.find({ creatorKey: c.key, status: { $ne: 'unlisted' } }).sort({ listedAt: -1 }),
  ])
  res.json({ creator: c.toPublic(), collections: collections.map((x) => x.toPublic()), items: items.map((n) => n.toPublic(req.user)) })
})

// POST /api/market/nfts/:id/buy
export const buy = asyncHandler(async (req, res) => {
  const user = req.user
  const nft = await Nft.findById(req.params.id)
  if (!nft) throw notFound('Item not found')
  if (nft.owner?.equals(user._id)) throw badRequest('You already own this item')
  if (nft.status === 'auction') throw badRequest('This item is on auction — place a bid instead')
  if (!['buy', 'new'].includes(nft.status)) throw badRequest('This item is not for sale')

  const price = nft.price
  // Take payment only if the balance covers it (atomic check)
  const paid = await User.findOneAndUpdate({ _id: user._id, balance: { $gte: price } }, { $inc: { balance: -price } }, { new: true })
  if (!paid) throw badRequest(`Insufficient balance — you need ${price} ETH`)

  // Transfer only if nobody bought it in the meantime
  const sellerId = nft.owner
  const updated = await Nft.findOneAndUpdate(
    { _id: nft._id, owner: sellerId, status: nft.status },
    { owner: user._id, ownerKey: null, status: 'unlisted', lastSale: price, $push: { history: price } },
    { new: true },
  )
  if (!updated) {
    await User.updateOne({ _id: user._id }, { $inc: { balance: price } }) // refund
    throw conflict('Someone else just bought this item')
  }

  const ops = [
    Activity.create({ user: user._id, kind: 'Bought', nft: nft._id, nftName: nft.name, seed: nft.seed, art: nft.art, price }),
    record(user._id, 'purchase', -price, { balanceAfter: paid.balance, description: `Bought ${nft.name}`, ref: nft._id }),
  ]
  if (sellerId) {
    ops.push(User.findByIdAndUpdate(sellerId, { $inc: { balance: price } }, { new: true })
      .then((seller) => record(sellerId, 'sale', price, { balanceAfter: seller?.balance, description: `Sold ${nft.name}`, ref: nft._id })))
    ops.push(Activity.create({ user: sellerId, kind: 'Sold', nft: nft._id, nftName: nft.name, seed: nft.seed, art: nft.art, price }))
  }
  await Promise.all(ops)
  res.json({ item: updated.toPublic(paid), user: paid.toPublic() })
})

// POST /api/market/nfts/:id/bid  { amount }
export const bid = asyncHandler(async (req, res) => {
  const user = req.user
  const amount = round(Number(req.body.amount), 4)
  const nft = await Nft.findById(req.params.id)
  if (!nft) throw notFound('Item not found')
  if (nft.status !== 'auction') throw badRequest('This item is not on auction')
  if (nft.endsAt && nft.endsAt.getTime() <= Date.now()) throw badRequest('This auction has ended')
  if (nft.owner?.equals(user._id)) throw badRequest('You cannot bid on your own item')
  const minBid = round(nft.price * 1.05, 4)
  if (!Number.isFinite(amount) || amount < minBid) throw badRequest(`Your bid must be at least ${minBid} ETH`)
  if (user.balance < amount) throw badRequest(`Insufficient balance — you have ${round(user.balance)} ETH`)

  // Only accept if the price hasn't moved since we read it
  const updated = await Nft.findOneAndUpdate(
    { _id: nft._id, price: nft.price, status: 'auction' },
    { price: amount, highestBidder: user._id, $inc: { bids: 1 } },
    { new: true },
  )
  if (!updated) throw conflict('Someone just outbid you — refresh and try again')
  await Activity.create({ user: user._id, kind: 'Bid', nft: nft._id, nftName: nft.name, seed: nft.seed, art: nft.art, price: amount })
  res.json({ item: updated.toPublic(user) })
})

// POST /api/market/nfts/:id/like  (toggles)
export const like = asyncHandler(async (req, res) => {
  const user = req.user
  const id = new mongoose.Types.ObjectId(req.params.id)
  const nft = await Nft.findById(id)
  if (!nft) throw notFound('Item not found')
  const liked = user.likes.some((x) => x.equals(id))
  await User.updateOne({ _id: user._id }, liked ? { $pull: { likes: id } } : { $addToSet: { likes: id } })
  const updated = await Nft.findByIdAndUpdate(id, { $inc: { likes: liked ? -1 : 1 } }, { new: true })
  res.json({ liked: !liked, likes: Math.max(0, updated.likes) })
})

// POST /api/market/creators/:id/follow  (toggles)
export const follow = asyncHandler(async (req, res) => {
  const user = req.user
  const creator = await Creator.findOne({ key: req.params.id })
  if (!creator) throw notFound('Creator not found')
  const following = user.following.includes(creator.key)
  await User.updateOne({ _id: user._id }, following ? { $pull: { following: creator.key } } : { $addToSet: { following: creator.key } })
  const updated = await Creator.findOneAndUpdate({ key: creator.key }, { $inc: { followers: following ? -1 : 1 } }, { new: true })
  res.json({ following: !following, followers: updated.followers })
})
