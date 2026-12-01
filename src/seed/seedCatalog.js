import Creator from '../models/Creator.js'
import Collection from '../models/Collection.js'
import Nft from '../models/Nft.js'
import Drop from '../models/Drop.js'
import { buildCatalog } from './catalog.js'

/**
 * Inserts the starter catalogue if the database is empty.
 * With { reset: true } it first removes the seeded catalogue (user accounts and user-created NFTs are kept).
 */
export async function seedCatalog({ reset = false } = {}) {
  if (reset) {
    await Promise.all([
      Creator.deleteMany({}),
      Collection.deleteMany({}),
      Nft.deleteMany({ catalogNo: { $ne: null } }),
      Drop.deleteMany({}),
    ])
  }
  if (await Collection.estimatedDocumentCount()) return { seeded: false }

  const { creators, collections, nfts, drop } = buildCatalog()
  await Creator.insertMany(creators)
  await Collection.insertMany(collections)
  await Nft.insertMany(nfts)
  await Drop.create(drop)
  return { seeded: true, creators: creators.length, collections: collections.length, nfts: nfts.length }
}
