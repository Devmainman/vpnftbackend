import Drop from '../models/Drop.js'
import Nft from '../models/Nft.js'
import User from '../models/User.js'
import Activity from '../models/Activity.js'
import { asyncHandler, badRequest, conflict, notFound, round } from '../utils/http.js'
import { record } from '../utils/ledger.js'

// GET /api/drops/current
export const currentDrop = asyncHandler(async (req, res) => {
  const drop = await Drop.findOne().sort({ endsAt: -1 })
  if (!drop) throw notFound('No live drop right now')
  res.json({ drop: drop.toPublic(), mintedByYou: req.user?.mintedFromDrop || 0 })
})

// POST /api/drops/current/mint  { quantity }
export const mint = asyncHandler(async (req, res) => {
  const user = req.user
  const qty = Number(req.body.quantity)
  const drop = await Drop.findOne().sort({ endsAt: -1 })
  if (!drop) throw notFound('No live drop right now')
  if (drop.endsAt.getTime() <= Date.now()) throw badRequest('This drop has ended')
  const left = drop.maxPerWallet - (user.mintedFromDrop || 0)
  if (!Number.isInteger(qty) || qty < 1) throw badRequest('Choose a quantity of at least 1')
  if (left <= 0) throw badRequest(`You've reached the ${drop.maxPerWallet}-per-account limit for this drop`)
  if (qty > left) throw badRequest(`You can mint ${left} more`)

  const cost = round(qty * drop.price)
  const paid = await User.findOneAndUpdate(
    { _id: user._id, balance: { $gte: cost }, mintedFromDrop: user.mintedFromDrop || 0 },
    { $inc: { balance: -cost, mintedFromDrop: qty } },
    { new: true },
  )
  if (!paid) throw badRequest(`Insufficient balance — minting ${qty} costs ${cost} ETH`)

  // Reserve token numbers only if supply remains
  const reserved = await Drop.findOneAndUpdate(
    { _id: drop._id, minted: { $lte: drop.supply - qty } },
    { $inc: { minted: qty } },
    { new: true },
  )
  if (!reserved) {
    await User.updateOne({ _id: user._id }, { $inc: { balance: cost, mintedFromDrop: -qty } })
    throw conflict('Not enough supply left — try a smaller quantity')
  }

  const firstNo = reserved.minted - qty + 1
  const docs = await Nft.insertMany(Array.from({ length: qty }, (_, i) => {
    const n = firstNo + i
    return {
      name: `${drop.name} #${n}`,
      collectionSlug: null,
      collectionName: drop.name,
      category: 'PFPs',
      art: 'pfp',
      seed: 9000 + n * 17,
      price: drop.price,
      lastSale: drop.price,
      creatorKey: drop.creatorKey,
      owner: user._id,
      status: 'unlisted',
      traits: [{ type: 'Phase', value: 'Public', rarity: 68 }, { type: 'Reveal', value: 'Pending', rarity: 100 }],
      history: [drop.price],
    }
  }))
  await record(user._id, 'mint', -cost, { balanceAfter: paid.balance, description: `Minted ${qty} × ${drop.name}`, ref: drop._id })
  await Activity.insertMany(docs.map((d) => ({ user: user._id, kind: 'Minted', nft: d._id, nftName: d.name, seed: d.seed, art: d.art, price: drop.price })))

  res.status(201).json({ items: docs.map((d) => d.toPublic(paid)), drop: reserved.toPublic(), user: paid.toPublic() })
})
