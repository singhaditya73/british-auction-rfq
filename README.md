# Gavel

A working British reverse-auction platform for freight RFQs. Suppliers compete openly by lowering their landed price; bids inside a configurable trigger window automatically extend the close, but never past a hard forced close.

Built as a pnpm monorepo: React SPA, Express/TypeScript API, PostgreSQL 16, and a shared Zod contract.

![Auction floor](docs/screenshots/listing.png)

## What it does

- **Open, descending bidding.** Every supplier can see the live ranking (L1, L2, L3…) and the price to beat. A supplier’s next quote must be strictly lower than its own previous best.
- **Automatic extensions.** A bid that lands inside the final `X` minutes and matches a configured trigger moves the close forward by `Y` minutes.
- **Three independent triggers.** Bid received, any rank change, or L1 change. Any combination can be armed per auction.
- **Absolute forced close.** Every extension is clamped at the forced close time. A bid after that ceiling is rejected by the server, whatever the client clock says.
- **Full audit trail.** Bid submissions, extensions, and blocked extensions are stored with server timestamps, the trigger(s) that fired, and the close times before and after.
- **Buyer and supplier views.** Listing with live clocks and status filters, detail view with ranked quotes, charge breakdowns, terms, extension rules, and activity log.

| Listing | Detail | Create |
| --- | --- | --- |
| ![Auction list](docs/screenshots/listing.png) | ![Auction detail](docs/screenshots/detail.png) | ![Create auction](docs/screenshots/create.png) |

On a phone the detail view reflows to a single column, keeping the clock, leaderboard, quote form, and audit trail in reach.

<img src="docs/screenshots/mobile-detail.png" width="290" alt="Auction detail on a phone" />

## Deliverables

| Assignment deliverable | Where |
| --- | --- |
| High-level design + architecture diagram | [`docs/HLD.md`](docs/HLD.md) |
| Database schema design | [`docs/SCHEMA.md`](docs/SCHEMA.md), [`apps/api/migrations/001_init.sql`](apps/api/migrations/001_init.sql) |
| Backend implementation | [`apps/api`](apps/api) |
| Frontend implementation | [`apps/web`](apps/web) |
| API reference | [`docs/API.md`](docs/API.md) |

## Stack

| Layer | Choice |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS 4, React Router 7, TanStack Query 5, React Hook Form + Zod |
| Backend | Node 24, TypeScript, Express 5, Zod 4, Pino |
| Database | PostgreSQL 16, raw `pg`, SQL migrations |
| Shared contract | `packages/shared` (DTO types + Zod schemas used by both apps) |
| Tooling | pnpm workspaces, Vitest, tsup, Docker Compose, nginx |

## Run it

### Full stack with Docker

```bash
docker compose up --build
```

- Web: <http://localhost:8080>
- API: <http://localhost:4000/api/health>
- Postgres: `localhost:5433` (`gavel` / `gavel` / `gavel`)

The API container runs migrations and seeds demo data on first boot. Data persists in the `gavel-db` volume; `docker compose down -v` wipes it.

### Local development

Requires Node 22+ and pnpm 10.

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
pnpm db:up          # starts Postgres on localhost:5433
pnpm db:migrate
pnpm db:seed
pnpm dev            # API :4000 + web :5173
```

Open <http://localhost:5173>. Vite proxies `/api` to the API.

Useful scripts:

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Run API and web together |
| `pnpm typecheck` | Typecheck all packages |
| `pnpm test` | Run the API domain and schema tests |
| `pnpm build` | Production build for API and web |
| `pnpm db:seed:reset` | Truncate and reseed the demo data |
| `pnpm db:migrate` | Apply pending SQL migrations |

The seed is relative to the current time and includes one live auction already inside its trigger window. Place a lower bid there and you will see the close move forward immediately.

## Demo data

| Reference | State | Why it is there |
| --- | --- | --- |
| `RFQ-2609-014` | Live, in trigger window, 1 extension | Bid on it to see an extension fire and the clock move |
| `RFQ-2609-013` | Live, outside window | Normal descending bidding |
| `RFQ-2609-012` | Live, outside window | A second lane with existing quotes |
| `RFQ-2609-011` | Scheduled | Bidding not open yet |
| `RFQ-2609-010` | Scheduled | Bidding not open yet |
| `RFQ-2609-009` | Closed | Finished naturally at the close time |
| `RFQ-2609-006` | Force-closed | Close reached the forced ceiling; includes a blocked-extension event |

## How the auction works

Let `X` be the trigger window in minutes, `Y` the extension duration, `C` the current close, and `F` the forced close (`F > C` at creation).

1. A bid is accepted only while `now ∈ [start, C)` and `now < F`.
2. Its landed total is `freight + origin + destination`.
3. Each supplier is ranked by its **best** quote: total ascending, then earliest submission, then bid id.
4. A new quote must be strictly lower than that supplier’s own previous best.
5. After the bid is inserted, if `now ≥ C − X` and at least one armed trigger matches:
   - `C′ = min(C + Y, F)`
   - if `C′ > C`, the close is updated and an `AUCTION_EXTENDED` event is logged;
   - if `C = F`, the bid is still accepted but an `EXTENSION_BLOCKED` event is logged.
6. The auction is `ACTIVE` while `now < C`; once it ends it is `CLOSED` if `C < F`, otherwise `FORCE_CLOSED`.

Statuses are derived from the stored timestamps, not maintained by a background job. The bid transaction is the only writer that moves `C`.

## Repository layout

```text
.
├── apps
│   ├── api
│   │   ├── migrations/001_init.sql
│   │   ├── src
│   │   │   ├── domain/auction.ts      # pure status, ranking, extension logic
│   │   │   ├── services/              # transactional use cases
│   │   │   ├── routes/                # HTTP surface
│   │   │   ├── db/                    # pool, migration runner, seed
│   │   │   └── http/                  # errors + middleware
│   │   └── tests/                     # domain and validation tests
│   └── web
│       └── src
│           ├── pages/                 # list, detail, create
│           ├── components/            # clock, leaderboard, bid form, activity
│           └── lib/                   # API client, formatting, hooks
├── packages/shared                    # DTOs + Zod schemas
├── docs                               # HLD, schema, API, screenshots
└── docker-compose.yml
```

## Engineering notes

- **Server owns time.** Every decision uses PostgreSQL `now()` inside the bid transaction, not a browser timestamp.
- **One writer per auction.** `SELECT … FOR UPDATE OF r` serialises concurrent bids for the same RFQ, so the “must be lower” check and the extension decision cannot race.
- **Transactional audit.** Bid, close-time update, extension row, and activity entries commit together or not at all.
- **Exact money.** Charges are `NUMERIC(14,2)`; totals are generated in the database.
- **One contract.** `packages/shared` defines request/response types and Zod schemas; the same schemas validate on the client and the API.
- **Derived state.** No cron or queue is needed to close auctions; state is a pure function of timestamps.
- **Polling, deliberately.** Live detail refreshes every 6 s and the list every 15 s. That is enough for this scope and avoids the operational cost of sockets; the domain model does not depend on it.

## Tests

```bash
pnpm test
```

30 Vitest cases cover ranking and tie-breaks, status derivation, trigger matching, clamping at the forced close, blocked extensions, and the shared Zod contracts (including forced close > close and lower-quote rules at the schema level).

`pnpm typecheck` and `pnpm build` are also clean. CI (`.github/workflows/ci.yml`) runs all three on every push.

## Scope and limitations

This is a focused assignment build, not a production procurement suite.

- No authentication or RBAC. Any visitor can act as any supplier; a real deployment needs buyer accounts, supplier identities, and signed bids.
- Single currency (`INR`) is stored per RFQ.
- Pricing is a single all-in total split into freight/origin/destination; there is no per-lane rate card or tax engine.
- Supplier discovery is a fixed seeded directory.
- The list is capped at 200 results and is not paginated.
- Real-time updates are polling-based rather than push.
- Production hardening would add rate limiting, structured audit export, and a managed secret store.
