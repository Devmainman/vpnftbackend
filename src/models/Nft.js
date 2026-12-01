import mongoose from 'mongoose'

/**
 * status: 'buy' (fixed price) | 'auction' | 'new' (fixed price, freshly listed) | 'unlisted'
 * owner: the user who holds it, or null while it's still held by the seeded creator (creatorKey).
 */
const nftSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    collectionSlug: { type: String, default: null },
    collectionName: { type: String, default: 'Unlisted' },
    category: String,
    art: { type: String, enum: ['abstract', 'pfp', '3d'], default: 'abstract' },
    seed: { type: Number, required: true },
    image: { type: String, default: null, select: false }, // data URL for uploaded art (loaded only on demand)
    hasImage: { type: Boolean, default: false },
    price: { type: Number, required: true, min: 0 },
    lastSale: Number,
    likes: { type: Number, default: 0 },
    creatorKey: { type: String, default: null },
    creatorUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    ownerKey: { type: String, default: null },
    status: { type: String, enum: ['buy', 'auction', 'new', 'unlisted'], default: 'buy', index: true },
    listedAt: { type: Date, default: Date.now },
    endsAt: Date,
    bids: { type: Number, default: 0 },
    highestBidder: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    traits: [{ type: { type: String }, value: String, rarity: Number, _id: false }],
    history: [Number],
    royalty: { type: Number, default: 5, min: 0, max: 10 },
    supply: { type: Number, default: 1 },
    catalogNo: Number, // stable number for seeded items
  },
  { timestamps: true },
)

nftSchema.methods.toPublic = function (viewer) {
  const o = this.toObject()
  return {
    id: o._id.toString(),
    name: o.name,
    description: o.description,
    collectionId: o.collectionSlug,
    collectionName: o.collectionName,
    category: o.category,
    art: o.art,
    seed: o.seed,
    hasImage: o.hasImage,
    price: o.price,
    lastSale: o.lastSale ?? o.price,
    likes: o.likes,
    creatorId: o.creatorKey,
    creatorUser: o.creatorUser ? o.creatorUser.toString() : null,
    owner: o.owner ? o.owner.toString() : null,
    ownerId: o.ownerKey,
    status: o.status,
    listedAt: o.listedAt,
    endsAt: o.endsAt ? new Date(o.endsAt).getTime() : null,
    bids: o.bids,
    traits: o.traits,
    history: o.history,
    royalty: o.royalty,
    supply: o.supply,
    mine: viewer ? !!o.owner && o.owner.toString() === viewer._id.toString() : false,
    createdByMe: viewer ? !!o.creatorUser && o.creatorUser.toString() === viewer._id.toString() : false,
    youAreHighestBidder: viewer ? !!o.highestBidder && o.highestBidder.toString() === viewer._id.toString() : false,
  }
}

export default mongoose.model('Nft', nftSchema)
