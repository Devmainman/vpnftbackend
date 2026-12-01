import 'dotenv/config'
import mongoose from 'mongoose'
import connectDB from '../config/db.js'
import { seedCatalog } from './seedCatalog.js'

const reset = process.argv.includes('--reset')

try {
  await connectDB()
  const result = await seedCatalog({ reset })
  console.log(result.seeded ? `Seeded: ${result.creators} creators, ${result.collections} collections, ${result.nfts} NFTs, 1 drop` : 'Catalogue already present — nothing to do (use --reset to rebuild it)')
} catch (err) {
  console.error('Seeding failed:', err.message)
  process.exitCode = 1
} finally {
  await mongoose.disconnect()
}
