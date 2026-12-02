import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import morgan from 'morgan'
import routes from './routes/index.js'
import connectDB from './config/db.js'
import { seedCatalog } from './seed/seedCatalog.js'
import { errorHandler, notFoundRoute } from './middleware/errorHandler.js'

/**
 * Checks configuration, connects to MongoDB and seeds the starter catalogue once.
 * Used by both entry points: src/server.js (local / any Node host) and api/index.js (Vercel).
 */
let readyPromise = null
export function ready() {
  if (!readyPromise) {
    readyPromise = (async () => {
      const missing = ['MONGO_URI', 'JWT_SECRET'].filter((k) => !process.env[k])
      if (missing.length) throw Object.assign(new Error(`Missing required environment variables: ${missing.join(', ')}`), { expose: true })
      if (process.env.JWT_SECRET === 'change-me' || process.env.JWT_SECRET.length < 32) {
        throw Object.assign(new Error('JWT_SECRET must be a long random value (at least 32 characters)'), { expose: true })
      }
      await connectDB()
      const seeded = await seedCatalog()
      if (seeded.seeded) console.log(`Seeded starter catalogue: ${seeded.nfts} NFTs across ${seeded.collections} collections`)
    })().catch((err) => { readyPromise = null; throw err })
  }
  return readyPromise
}

const app = express()

// CLIENT_ORIGINS: comma-separated; entries may use * (e.g. https://vpnftwebsite-*.vercel.app for preview deploys)
const originRules = (process.env.CLIENT_ORIGINS || 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim().replace(/\/$/, ''))
  .filter(Boolean)
  .map((s) => (s.includes('*') ? new RegExp(`^${s.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[a-z0-9-]+')}$`, 'i') : s))
export const allowedOrigin = (origin) => originRules.some((r) => (typeof r === 'string' ? r === origin : r.test(origin)))

app.set('trust proxy', 1) // correct client IPs behind Vercel/Render proxies (rate limiting)
// Allow the frontend (a different origin) to display uploaded images served by the API
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }))
app.use(cors({
  origin(origin, cb) {
    // Allow same-origin/server-to-server calls (no Origin header) and listed frontends
    if (!origin || allowedOrigin(origin)) return cb(null, true)
    return cb(Object.assign(new Error(`Origin ${origin} is not allowed by CORS`), { status: 403 }))
  },
}))
app.use(express.json({ limit: '4mb' })) // room for a 2 MB uploaded image as a data URL (Vercel caps bodies at 4.5 MB)
if (process.env.NODE_ENV !== 'test') app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'))

app.get('/', (req, res) => res.json({ name: 'VPNFT API', health: '/api/health' }))
app.use('/api', routes)
app.use(notFoundRoute)
app.use(errorHandler)

export default app
