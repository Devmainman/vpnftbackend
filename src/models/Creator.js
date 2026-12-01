import mongoose from 'mongoose'

/** Featured marketplace artists (seeded). */
const creatorSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  handle: String,
  seed: Number,
  verified: Boolean,
  volume: Number,
  followers: { type: Number, default: 0 },
  items: Number,
})

creatorSchema.methods.toPublic = function () {
  const { key, name, handle, seed, verified, volume, followers, items } = this
  return { id: key, name, handle, seed, verified, volume, followers, items }
}

export default mongoose.model('Creator', creatorSchema)
