import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import morgan from 'morgan'
import routes from './routes/index.js'
import { errorHandler, notFoundRoute } from './middleware/errorHandler.js'

const app = express()

const origins = (process.env.CLIENT_ORIGINS || 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)

app.set('trust proxy', 1) // correct client IPs behind Render/Railway/Vercel proxies (rate limiting)
// Allow the frontend (a different origin) to display uploaded images served by the API
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }))
app.use(cors({
  origin(origin, cb) {
    // Allow same-origin/server-to-server calls (no Origin header) and listed frontends
    if (!origin || origins.includes(origin)) return cb(null, true)
    return cb(new Error(`Origin ${origin} is not allowed by CORS`))
  },
}))
app.use(express.json({ limit: '4mb' })) // room for a 2 MB uploaded image as a data URL
if (process.env.NODE_ENV !== 'test') app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'))

app.get('/', (req, res) => res.json({ name: 'VPNFT API', docs: 'See README.md', health: '/api/health' }))
app.use('/api', routes)
app.use(notFoundRoute)
app.use(errorHandler)

export default app
