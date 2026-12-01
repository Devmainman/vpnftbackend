/**
 * Deterministic starter catalogue: creators, collections, NFTs and the featured drop.
 * Uses the same seeded generator as the original frontend so artwork seeds match.
 */
export function mulberry(seed) {
  let a = seed >>> 0
  return function () {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length)]
const round = (n, d = 3) => +n.toFixed(d)

export const CHAINS = ['Ethereum', 'Base', 'Polygon', 'Arbitrum', 'Solana']
export const CATEGORIES = ['Art', 'Generative', 'PFPs', 'Gaming', 'Photography', 'Music', 'Virtual Worlds']
const ART_BY_CATEGORY = { PFPs: 'pfp', Gaming: 'pfp', Art: '3d', Music: '3d', 'Virtual Worlds': '3d', Generative: 'abstract', Photography: 'abstract' }

const CREATOR_NAMES = [
  'Mira Vale', 'Kofi Ansah', 'Juno Park', 'Ari Solis', 'Theo Brandt', 'Lena Okafor',
  'Rui Tanaka', 'Sasha Ivers', 'Noor Haddad', 'Elio Marchetti', 'Yara Quinn', 'Dex Moreau',
]
const COLLS = [
  ['Acid Bloom', 'Generative'], ['Neon Monks', 'PFPs'], ['Citrus Cartel', 'PFPs'],
  ['Void Walkers', 'Gaming'], ['Lemonade Labs', 'Art'], ['Glitch Saints', 'Art'],
  ['Solar Drift', 'Photography'], ['Zest Protocol', 'Generative'], ['Night Orchard', 'Art'],
  ['Hyper Peel', 'Music'], ['Static Bloom', 'Virtual Worlds'], ['Kinetic Ghosts', 'Gaming'],
]
const TRAITS = {
  Background: ['Paper', 'Obsidian', 'Fog', 'Signal', 'Cobalt', 'Chrome'],
  Form: ['Orb', 'Ring', 'Lattice', 'Wave', 'Sun', 'Shard'],
  Aura: ['Calm', 'Static', 'Radiant', 'Hollow', 'Electric'],
  Texture: ['Matte', 'Gloss', 'Grain', 'Liquid'],
  Edition: ['Genesis', 'Second Wave', 'Artist Proof'],
}

export function buildCatalog(now = Date.now()) {
  const r = mulberry(20261128)

  const creators = CREATOR_NAMES.map((name, i) => ({
    key: String(i + 1),
    name,
    handle: '@' + name.toLowerCase().replace(/\s+/g, '.'),
    seed: 1000 + i * 37,
    verified: r() > 0.3,
    volume: round(r() * 900 + 40, 1),
    followers: Math.floor(r() * 48000 + 1200),
    items: Math.floor(r() * 240 + 12),
  }))

  const collections = COLLS.map(([name, category], i) => {
    const floor = round(r() * 2.4 + 0.04)
    return {
      slug: name.toLowerCase().replace(/\s+/g, '-'),
      name,
      category,
      chain: CHAINS[i % CHAINS.length],
      art: ART_BY_CATEGORY[category],
      seed: 500 + i * 91,
      creatorKey: String((i % creators.length) + 1),
      verified: r() > 0.25,
      floor,
      volume: round(floor * (r() * 4000 + 600), 1),
      items: Math.floor(r() * 9000 + 1000),
      owners: Math.floor(r() * 4000 + 400),
      listed: round(r() * 14 + 1, 1),
      description: `${name} is a ${category.toLowerCase()} series exploring texture, signal and colour — every piece is generated on-chain and shaped by its collector community.`,
    }
  })

  const nfts = Array.from({ length: 60 }, (_, i) => {
    const c = collections[i % collections.length]
    const roll = r()
    const status = roll < 0.34 ? 'auction' : roll < 0.82 ? 'buy' : 'new'
    const price = round(c.floor * (0.9 + r() * 2.6))
    const nft = {
      catalogNo: i + 1,
      name: `${c.name.split(' ')[0]} #${Math.floor(r() * 9000) + 100}`,
      collectionSlug: c.slug,
      collectionName: c.name,
      category: c.category,
      art: c.art,
      seed: 7000 + i * 131,
      price,
      lastSale: round(price * (0.6 + r() * 0.6)),
      likes: Math.floor(r() * 900 + 4),
      creatorKey: c.creatorKey,
      ownerKey: String(Math.floor(r() * creators.length) + 1),
      status,
      listedAt: new Date(now - Math.floor(r() * 7 * 864e5)),
      endsAt: new Date(now + Math.floor(r() * 30 * 36e5 + 20 * 6e4) + 3 * 864e5), // auctions run a few days after seeding
      bids: Math.floor(r() * 24),
    }
    nft.traits = Object.entries(TRAITS).map(([type, values]) => ({ type, value: pick(r, values), rarity: round(r() * 28 + 1, 1) }))
    nft.history = Array.from({ length: 14 }, () => round(price * (0.5 + r() * 0.8)))
    return nft
  })

  const drop = {
    slug: 'zest-genesis',
    name: 'Zest Genesis',
    supply: 10000,
    minted: 6842,
    price: 0.045,
    maxPerWallet: 5,
    previewSeeds: [9101, 9233, 9377, 9419, 9551, 9683],
    creatorKey: '1',
    phases: [
      { name: 'Allowlist', price: 0.035, status: 'ended', note: '1,500 wallets · 2 per wallet' },
      { name: 'Public', price: 0.045, status: 'live', note: 'Open to all · 5 per wallet' },
      { name: 'Reveal', price: null, status: 'upcoming', note: '48h after sell-out' },
    ],
    endsAt: new Date(now + 14 * 864e5),
  }

  return { creators, collections, nfts, drop }
}

/** Ranking figures for a time window — deterministic per window so the table is stable. */
export function rankCollections(collections, window) {
  const mult = { '1h': 0.04, '6h': 0.2, '24h': 1, '7d': 6.5 }[window] ?? 1
  const rr = mulberry(String(window).split('').reduce((a, ch) => a + ch.charCodeAt(0) * 7, 13))
  return collections
    .map((c) => ({
      ...c,
      windowVolume: round(c.volume * mult * (0.4 + rr()), 1),
      change: round((rr() - 0.4) * 80, 1),
      floorNow: round(c.floor * (0.85 + rr() * 0.3)),
    }))
    .sort((a, b) => b.windowVolume - a.windowVolume)
}

/** Seven-point trend line for a collection's sparkline. */
export function trendFor(seed, up) {
  const rr = mulberry(seed * 7 + 3)
  let v = 50
  return Array.from({ length: 7 }, () => +(v += (rr() - (up ? 0.38 : 0.62)) * 18).toFixed(2))
}
