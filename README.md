# VPNFT API

Node + Express + MongoDB backend for the VPNFT marketplace: accounts (email/password with JWT),
the marketplace catalogue, buying, bidding, likes, follows, the live drop, and user-created NFTs.

## Run locally

```bash
npm install
cp .env.example .env   # then fill in MONGO_URI and JWT_SECRET
npm run dev            # http://localhost:5000
```

On first start against an empty database the server seeds the starter catalogue
(12 creators, 12 collections, 60 NFTs, 1 drop). To rebuild it later: `npm run seed:reset`
(keeps user accounts and NFTs users created or minted).

## Environment

| Variable | Purpose |
| --- | --- |
| `MONGO_URI` | MongoDB connection string |
| `JWT_SECRET` | Long random string that signs login tokens |
| `JWT_EXPIRES_IN` | Session length, default `7d` |
| `CLIENT_ORIGINS` | Comma-separated frontend URLs allowed by CORS (add your Vercel URL in production) |
| `STARTING_BALANCE` | Balance credited to new accounts, default `0` |
| `CREATE_FEE` | Fee to create (mint) an NFT, default `0.01` |
| `MIN_WITHDRAWAL` | Smallest withdrawal, default `0.01` |
| `PORT` | Default `5000` |

## API

All routes are under `/api`. Everything except signup, login and health needs
`Authorization: Bearer <token>`.

| Method | Path | |
| --- | --- | --- |
| POST | `/auth/signup` | `{ username, email, password }` → `{ token, user }` |
| POST | `/auth/login` | `{ email, password }` → `{ token, user }` |
| GET | `/auth/me` | Current user |
| PATCH | `/users/me` | `{ displayName, bio, walletAddress, notify }` |
| GET | `/users/me/overview` | Dashboard numbers + recent activity |
| GET | `/users/me/nfts` | Items the user owns |
| GET | `/users/me/activity` | `?kind=Bought|Sold|Bid|Minted|Created|Listed|Unlisted` |
| GET | `/users/me/watchlist` | Liked items and followed creators |
| GET | `/market/nfts` | `?q&status&category&collection&min&max&sort` |
| GET | `/market/nfts/:id` | Item with collection, creator, owner, history |
| POST | `/market/nfts/:id/buy` | Buy a fixed-price item |
| POST | `/market/nfts/:id/bid` | `{ amount }` — at least 5% above the current bid |
| POST | `/market/nfts/:id/like` | Toggle like |
| GET | `/market/collections`, `/market/collections/:slug` | |
| GET | `/market/rankings` | `?window=1h|6h|24h|7d&category&chain` |
| GET | `/market/creators`, `/market/creators/:id` | |
| POST | `/market/creators/:id/follow` | Toggle follow |
| GET | `/drops/current` | Live drop |
| POST | `/drops/current/mint` | `{ quantity }` |
| POST | `/nfts` | Create an NFT (uploaded image ≤ 2 MB as a data URL, or a generated `seed` + `art`) |
| PATCH | `/nfts/:id/listing` | `{ status: buy|auction|unlisted, price }` (owner only) |

### Wallet (deposits & withdrawals)

| Method | Path | |
| --- | --- | --- |
| GET | `/wallet/summary` | Balance, pending totals, min withdrawal, minting fee |
| GET | `/wallet/methods` | Active deposit addresses |
| POST | `/wallet/deposits` | `{ methodId, amount, txHash, proofImage? }` → pending until an admin approves |
| GET | `/wallet/deposits` | The user's deposits |
| POST | `/wallet/withdrawals` | `{ amount, network, address }` — amount is held from the balance immediately |
| POST | `/wallet/withdrawals/:id/cancel` | Cancel a pending withdrawal (funds returned) |
| GET | `/wallet/transactions` | Ledger of every balance movement |

### Admin (requires an admin account)

| Method | Path | |
| --- | --- | --- |
| GET | `/admin/stats` | Pending counts |
| GET / PATCH | `/admin/deposits`, `/admin/deposits/:id` | Review; `{ status: approved|rejected, note }` — approving credits the balance once |
| GET / PATCH | `/admin/withdrawals`, `/admin/withdrawals/:id` | `{ status, payoutTxHash, note }` — approving needs the payout hash; rejecting refunds |
| GET / POST / PATCH / DELETE | `/admin/payment-methods[/:id]` | Deposit addresses users see |

**Make yourself an admin:** sign up on the website, then run `npm run make-admin -- you@example.com`
(`--revoke` removes it). Admins get an **Admin** section in the dashboard, where you add your real
deposit addresses first — users can't deposit until at least one exists.

## Notes

- New accounts start at `STARTING_BALANCE` (default 0) and fund their balance through deposits.
- Creating an NFT costs `CREATE_FEE` (default 0.01 ETH); drop mints cost the drop price.
- Deposits and withdrawals are confirmed manually by an admin; the platform does not watch the blockchain itself.

- Balances are stored in the database; marketplace purchases move balances between accounts, not on-chain tokens.
- Auctions take bids but are not settled automatically when they end yet.
- Uploaded images are stored in MongoDB; for production volume move them to object storage (S3, Cloudinary, Vercel Blob).
