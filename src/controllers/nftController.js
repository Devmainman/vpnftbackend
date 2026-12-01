import Nft from '../models/Nft.js'
import Collection from '../models/Collection.js'
import Activity from '../models/Activity.js'
import User from '../models/User.js'
import { record } from '../utils/ledger.js'
import { asyncHandler, badRequest, forbidden, notFound, round } from '../utils/http.js'

const MAX_IMAGE_CHARS = 2_800_000 // ≈ 2 MB image as a data URL
const ART_KINDS = ['abstract', 'pfp', '3d']
export const createFee = () => Number(process.env.CREATE_FEE ?? 0.01)

// POST /api/nfts  { name, description, collection, price, listing, royalty, supply, image? | (seed, art) }
export const createNft = asyncHandler(async (req, res) => {
  const user = req.user
  const b = req.body || {}
  const errors = {}

  const name = typeof b.name === 'string' ? b.name.trim() : ''
  if (!name || name.length > 60) errors.name = 'Give your piece a name (up to 60 characters)'
  const description = typeof b.description === 'string' ? b.description.trim().slice(0, 500) : ''
  const price = round(Number(b.price), 4)
  if (!Number.isFinite(price) || price <= 0 || price > 10000) errors.price = 'Price must be between 0 and 10,000 ETH'
  const royalty = Number(b.royalty ?? 5)
  if (!Number.isFinite(royalty) || royalty < 0 || royalty > 10) errors.royalty = 'Royalty must be between 0% and 10%'
  const supply = Number(b.supply ?? 1)
  if (!Number.isInteger(supply) || supply < 1 || supply > 10000) errors.supply = 'Editions must be a whole number from 1 to 10,000'
  const listing = b.listing === 'auction' ? 'auction' : 'buy'

  let image = null
  if (b.image) {
    if (typeof b.image !== 'string' || !/^data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,/.test(b.image)) errors.image = 'Upload a PNG, JPG, GIF, WEBP or SVG image'
    else if (b.image.length > MAX_IMAGE_CHARS) errors.image = 'Image must be 2 MB or smaller'
    else image = b.image
  }
  const art = ART_KINDS.includes(b.art) ? b.art : 'abstract'
  const seed = Number.isInteger(Number(b.seed)) ? Number(b.seed) : Math.floor(Math.random() * 1e6)
  if (Object.keys(errors).length) throw badRequest('Please fix the highlighted fields', errors)

  let collectionSlug = null
  let collectionName = 'My first collection'
  let category = 'Art'
  if (b.collection) {
    const c = await Collection.findOne({ slug: String(b.collection) })
    if (!c) throw badRequest('That collection does not exist')
    collectionSlug = c.slug; collectionName = c.name; category = c.category
  }

  // Charge the minting fee up front (atomic balance check)
  const fee = createFee()
  let payer = user
  if (fee > 0) {
    payer = await User.findOneAndUpdate({ _id: user._id, balance: { $gte: fee } }, { $inc: { balance: -fee } }, { new: true })
    if (!payer) throw badRequest(`Minting costs ${fee} ETH — deposit funds to continue`, { balance: 'Insufficient balance for the minting fee' })
  }

  let nft
  try {
    nft = await Nft.create({
    name, description, collectionSlug, collectionName, category, art, seed,
    image, hasImage: !!image, price, lastSale: price, royalty, supply,
    creatorUser: user._id, owner: user._id, status: listing,
    endsAt: listing === 'auction' ? new Date(Date.now() + 24 * 36e5) : undefined,
    traits: [{ type: 'Edition', value: `1 of ${supply}`, rarity: 100 }, { type: 'Royalty', value: `${royalty}%`, rarity: 100 }],
    history: [price],
    })
  } catch (err) {
    if (fee > 0) await User.updateOne({ _id: user._id }, { $inc: { balance: fee } }) // refund if saving failed
    throw err
  }
  if (fee > 0) await record(user._id, 'mint', -fee, { balanceAfter: payer.balance, description: `Minting fee for ${nft.name}`, ref: nft._id })
  await Activity.create({ user: user._id, kind: 'Created', nft: nft._id, nftName: nft.name, seed: nft.seed, art: nft.art, price: null })
  res.status(201).json({ item: nft.toPublic(user), user: payer.toPublic() })
})

// GET /api/nfts/:id/image — public, so <img> tags can load uploaded artwork
export const getImage = asyncHandler(async (req, res) => {
  const nft = await Nft.findById(req.params.id).select('+image')
  const m = nft?.image?.match(/^data:(image\/[a-z+]+);base64,(.+)$/)
  if (!m) throw notFound('Image not found')
  res.set('Content-Type', m[1])
  res.set('Cache-Control', 'public, max-age=86400')
  // SVG uploads can carry scripts; serve them sandboxed
  if (m[1] === 'image/svg+xml') res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox")
  res.send(Buffer.from(m[2], 'base64'))
})

// PATCH /api/nfts/:id/listing  { status: 'buy' | 'auction' | 'unlisted', price? }
export const updateListing = asyncHandler(async (req, res) => {
  const user = req.user
  const nft = await Nft.findById(req.params.id)
  if (!nft) throw notFound('Item not found')
  if (!nft.owner?.equals(user._id)) throw forbidden('Only the owner can change this listing')
  const status = req.body.status
  if (!['buy', 'auction', 'unlisted'].includes(status)) throw badRequest('Status must be buy, auction or unlisted')
  if (nft.status === 'auction' && nft.bids > 0 && status !== 'auction') throw badRequest('This auction already has bids and cannot be withdrawn')

  if (status !== 'unlisted') {
    const price = round(Number(req.body.price ?? nft.price), 4)
    if (!Number.isFinite(price) || price <= 0 || price > 10000) throw badRequest('Price must be between 0 and 10,000 ETH')
    nft.price = price
    nft.listedAt = new Date()
    if (status === 'auction') { nft.endsAt = new Date(Date.now() + 24 * 36e5); nft.bids = 0; nft.highestBidder = null }
  }
  nft.status = status
  await nft.save()
  await Activity.create({ user: user._id, kind: status === 'unlisted' ? 'Unlisted' : 'Listed', nft: nft._id, nftName: nft.name, seed: nft.seed, art: nft.art, price: status === 'unlisted' ? null : nft.price })
  res.json({ item: nft.toPublic(user) })
})
