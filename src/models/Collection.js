import mongoose from 'mongoose'

const collectionSchema = new mongoose.Schema({
  slug: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  category: String,
  chain: String,
  art: String,
  seed: Number,
  creatorKey: String,
  verified: Boolean,
  floor: Number,
  volume: Number,
  items: Number,
  owners: Number,
  listed: Number,
  description: String,
})

collectionSchema.methods.toPublic = function () {
  const o = this.toObject()
  return {
    id: o.slug, name: o.name, category: o.category, chain: o.chain, art: o.art, seed: o.seed,
    creatorId: o.creatorKey, verified: o.verified, floor: o.floor, volume: o.volume,
    items: o.items, owners: o.owners, listed: o.listed, description: o.description,
  }
}

export default mongoose.model('Collection', collectionSchema)
