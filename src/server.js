import 'dotenv/config'
import app from './app.js'
import connectDB from './config/db.js'
import { seedCatalog } from './seed/seedCatalog.js'

const PORT = Number(process.env.PORT) || 5000

if (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'change-me') {
  console.error('JWT_SECRET is missing or still the placeholder — set a long random value in .env')
  process.exit(1)
}

try {
  await connectDB()
  const seeded = await seedCatalog()
  if (seeded.seeded) console.log(`Seeded starter catalogue: ${seeded.nfts} NFTs across ${seeded.collections} collections`)
  app.listen(PORT, () => console.log(`VPNFT API listening on http://localhost:${PORT}`))
} catch (err) {
  console.error('Failed to start:', err.message)
  process.exit(1)
}
