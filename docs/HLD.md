# High-Level Design — Gavel

## 1. Purpose and scope

Gavel runs **British reverse auctions** for freight RFQs. Buyers publish a lane and a timeline; carriers compete openly by lowering their all-in price. Activity near the close buys the auction more time, up to an absolute forced close.

This document covers the system design, domain rules, data flow, concurrency approach, and deployment topology. The schema is documented separately in [`SCHEMA.md`](SCHEMA.md) and the HTTP surface in [`API.md`](API.md).

### Goals

1. Enforce the British-auction rules **server-side**, including monotonic pricing, trigger matching, extension clamping, and forced close.
2. Keep the ranking and quote history consistent under concurrent bids.
3. Give buyers and suppliers a fast, legible live view without a scheduler dependency.
4. Keep the domain logic pure and testable, separate from HTTP and SQL.

### Non-goals

- Authentication, supplier onboarding, and RBAC.
- Payments, invoicing, or tax calculation.
- Multi-currency conversion.
- Push infrastructure (WebSockets/SSE); polling is sufficient here.
- Route optimisation or carrier capacity planning.

## 2. Actors and use cases

| Actor | Use cases |
| --- | --- |
| Buyer / sourcing manager | Create an RFQ, choose timeline and triggers, watch the floor, read the activity log |
| Supplier / carrier | Choose its carrier identity, submit a lower quote, see its rank and the price to beat |
| Operator (implicit) | Read structured logs; inspect persisted audit events |

Core use cases:

1. **Create auction** with name, reference, lane, service type, pickup date, bid start, bid close, forced close, `X`, `Y`, and triggers.
2. **List auctions** with lowest quote, current close, forced close, status, and filters.
3. **View an auction** with every bid sorted by price, best-per-supplier leaderboard with L1/L2/L3 ranks, charge split, terms, rules, and activity.
4. **Place a quote** that may extend the close.
5. **Observe an extension** — the new close, the trigger(s), and the activity entry.

## 3. Functional rules

### 3.1 Auction lifecycle

`SCHEDULED → ACTIVE → CLOSED | FORCE_CLOSED`.

Status is **derived**, not stored:

```text
SCHEDULED      now < bid_start_at
ACTIVE         bid_start_at <= now < bid_close_at
FORCE_CLOSED   now >= bid_close_at AND bid_close_at = forced_close_at
CLOSED         now >= bid_close_at AND bid_close_at < forced_close_at
```

`bid_close_at <= forced_close_at` is a database invariant. Creation requires strict `forced_close_at > bid_close_at`; an extension may clamp the two to equality at runtime.

```mermaid
stateDiagram-v2
    [*] --> SCHEDULED: RFQ published
    SCHEDULED --> ACTIVE: bid_start_at reached
    ACTIVE --> ACTIVE: bid accepted + trigger fires<br/>close = min(close + Y, forced)
    ACTIVE --> CLOSED: close reached<br/>(close < forced)
    ACTIVE --> FORCE_CLOSED: forced close reached<br/>(close = forced)
    CLOSED --> [*]
    FORCE_CLOSED --> [*]
```

Because state is a pure function of `(start, close, forced, now)`, there is no cron job to close auctions and no “stale state” failure mode. The only mutation that moves the boundary is an accepted bid.

### 3.2 Ranking

Each supplier is represented by its **best** (lowest) quote. Ranking order:

1. landed total ascending (`freight + origin + destination`);
2. earlier submission time;
3. bid id, for deterministic ties.

The leaderboard exposes `L1`, `L2`, `L3`, … and each supplier’s submission count. Every individual bid is retained and shown in “All quotes” sorted by price.

### 3.3 Descending-only quotes

A supplier’s new landed total must be **strictly lower** than its own previous best. This is checked while holding the auction lock, so two simultaneous quotes cannot both pass. A rejected quote returns `409 QUOTE_NOT_LOWER` with the previous price.

### 3.4 Extension algorithm

Inputs: current close `C`, forced close `F`, window `X`, extension `Y`, armed triggers, ranking before and after the bid, server time `now`.

```text
accept bid while now < C and now < F
inWindow = (now >= C - X) and (now < C)

reasons = []
if inWindow:
  if triggerOnBid:                     reasons += BID_RECEIVED
  if triggerOnAnyRankChange && changed: reasons += ANY_RANK_CHANGE
  if triggerOnL1Change && l1Changed:    reasons += L1_RANK_CHANGE

if reasons is empty: no extension
else:
  next = min(C + Y, F)
  if next > C: update close to next; log AUCTION_EXTENDED
  else:        log EXTENSION_BLOCKED (C already equals F)
```

All three triggers are independent. A single bid can match all three; the activity entry records every reason. The window moves with the close, so each extension creates a new final-`X`-minute window.

**Worked example** — `X = 10`, `Y = 5`, `C = 15:00`, `F = 15:30`:

| Event | In window? | New close | Record |
| --- | --- | --- | --- |
| Bid at 14:54 | Yes (window 14:50–15:00) | 15:05 | Extended +5 |
| Bid at 15:02 | Yes (window 14:55–15:05) | 15:10 | Extended +5 |
| … | … | … | … |
| Bid at 15:29 when `C = 15:30` | Yes | 15:30 (clamped) | Blocked at ceiling |
| Bid at 15:30 | No — `now = F` | 15:30 | Rejected `AUCTION_FORCE_CLOSED` |

### 3.5 Validation

- Forced close must be strictly later than bid close (shared Zod schema).
- Bid close must be after bid start.
- Trigger window and extension duration are whole minutes in `[1, 1440]`.
- At least one trigger must be armed.
- The landed total must be greater than zero; each charge is non-negative.
- Transit is 1–60 days; validity is 1–365 days.
- Reference is 3–32 characters, unique, normalised to uppercase.
- All timestamps are validated, converted to ISO on the client, and stored as `timestamptz`.

## 4. Architecture

### 4.1 System context

```mermaid
flowchart LR
    Buyer["Buyer<br/>(sourcing manager)"] -->|HTTPS| Web
    Supplier["Supplier<br/>(carrier)"] -->|HTTPS| Web

    subgraph Gavel["Gavel deployment"]
        Web["React SPA<br/>apps/web"]
        Proxy["nginx<br/>static files + /api proxy"]
        API["Express API<br/>apps/api"]
        DB[("PostgreSQL 16")]
    end

    Web -->|"JSON over /api"| Proxy
    Proxy --> API
    API -->|"parameterised SQL<br/>transactions"| DB
    API -.->|"structured JSON logs"| Logs["stdout / log platform"]
```

In development the Vite dev server proxies `/api` to `localhost:4000`. In Docker, nginx serves the built SPA and proxies `/api` to the API container, so the browser only talks to one origin.

### 4.2 Containers and responsibilities

```mermaid
flowchart TB
    subgraph Browser
        Routes["React Router<br/>/ · /auctions/:id · /auctions/new"]
        Query["TanStack Query<br/>cache + polling"]
        Forms["React Hook Form<br/>+ shared Zod schemas"]
        UI["Design system<br/>clock · leaderboard · activity"]
    end

    subgraph API["apps/api"]
        Router["Express routes<br/>validate + map errors"]
        RfqSvc["RFQ service<br/>list · detail · create"]
        BidSvc["Bid service<br/>transactional use case"]
        Domain["Pure domain<br/>status · ranking · extension"]
        Shared["@gavel/shared<br/>DTOs + Zod"]
        Pool["pg pool"]
        Migrate["Migration runner"]
        Seed["Seed script"]
    end

    DB[("PostgreSQL")]

    Routes --> Query
    Query -->|"fetch /api"| Router
    Forms --> Shared
    Router --> RfqSvc
    Router --> BidSvc
    RfqSvc --> Domain
    BidSvc --> Domain
    RfqSvc --> Pool
    BidSvc --> Pool
    Pool --> DB
    Migrate --> DB
    Seed --> DB
```

### 4.3 Module layout

| Path | Responsibility |
| --- | --- |
| `packages/shared/src/constants.ts` | Status labels, service types, trigger types |
| `packages/shared/src/types.ts` | API DTO contract |
| `packages/shared/src/schemas.ts` | `createRfqSchema`, `placeBidSchema` — one source of truth for validation |
| `apps/api/src/domain/auction.ts` | Pure `deriveStatus`, `rankSuppliers`, `isInTriggerWindow`, `evaluateExtension` |
| `apps/api/src/services/bidService.ts` | Locking, monotonic check, insert, extension, audit, response |
| `apps/api/src/services/rfqService.ts` | List/detail/create queries, aggregation, DTO mapping, bid guard |
| `apps/api/src/routes/rfqs.ts` | HTTP routes, query/ID validation, status codes |
| `apps/api/src/db/` | Pool, transactional helper, migration runner, seed |
| `apps/api/src/http/` | `HttpError`, Zod body validation, error handler |
| `apps/web/src/pages/` | Listing, detail, create |
| `apps/web/src/components/` | Clock, countdown, leaderboard, bid form, activity, shell, toasts |
| `apps/web/src/lib/` | Typed API client, formatting, tick clock, debounce |

The domain layer has **no** imports from Express, `pg`, or React. That keeps the auction rules directly unit-testable.

## 5. Critical flow — placing a bid

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant A as Express API
    participant D as Domain
    participant P as PostgreSQL

    B->>A: POST /api/rfqs/:id/bids
    A->>A: Zod validate body + UUID
    A->>P: BEGIN
    A->>P: SELECT rfq + config ... FOR UPDATE OF r
    P-->>A: row + server now()
    A->>D: deriveStatus(...)
    alt not active / past forced close
        D-->>A: reject
        A-->>B: 409 AUCTION_CLOSED / FORCE_CLOSED
    else active
        A->>P: SELECT supplier
        A->>P: SELECT all bids (for ranking)
        A->>D: rankSuppliers(previous)
        A->>A: total < previousBest ? continue : 409 QUOTE_NOT_LOWER
        A->>P: INSERT bid
        A->>D: rankSuppliers(previous + new)
        A->>D: evaluateExtension(...)
        alt trigger matched and room available
            A->>P: UPDATE rfqs SET bid_close_at
            A->>P: INSERT auction_extensions
            A->>P: INSERT activity_log (AUCTION_EXTENDED)
        else trigger matched at ceiling
            A->>P: INSERT activity_log (EXTENSION_BLOCKED)
        end
        A->>P: INSERT activity_log (BID_PLACED)
        A->>P: COMMIT
        A-->>B: 201 { bid, supplierRank, extension, serverTime }
    end
```

### 5.1 Concurrency

The auction row is the serialisation point:

```sql
SELECT ... FROM rfqs r ... WHERE r.id = $1 FOR UPDATE OF r;
```

Two bids on the same RFQ are processed one after the other. This makes the following safe without advisory locks or optimistic retries:

- the “strictly lower than own best” check;
- the before/after ranking comparison used by the rank-change triggers;
- the read-modify-write of `bid_close_at`;
- duplicate extension rows for one bid.

Bids on different auctions proceed in parallel. The lock is held for one short transaction; no external calls occur inside it.

### 5.2 Read consistency

Listing and detail reads use a single database snapshot per query. Summaries use `LEFT JOIN LATERAL` subqueries for bid counts, supplier counts, extension counts, and the lowest bid, so no N+1 queries are issued. The detail endpoint fetches summary, bids, extensions, and activity in parallel and then assembles the leaderboard in memory from the same bid set.

### 5.3 Time

Every server decision reads `now()` from PostgreSQL inside the transaction. The browser clock is display-only:
- the header clock and countdowns tick locally;
- “can I bid?” comes from `canBid` on the detail payload;
- the authoritative accept/reject decision is made in SQL transaction time.

This avoids skew between containers and client devices.

## 6. API design

All endpoints are under `/api`. Success responses are `{ "data": ... }`; the list adds `meta`. Errors are `{ "error": { "code", "message", "details?" } }`.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Liveness + database check |
| `GET` | `/suppliers` | Carrier directory for the quote form |
| `GET` | `/rfqs` | List with `status` and `q` filters + counts/stats |
| `POST` | `/rfqs` | Create an RFQ and its config atomically |
| `GET` | `/rfqs/:id` | Detail: bids, leaderboard, extensions, activity, `canBid`, trigger-window flag |
| `POST` | `/rfqs/:id/bids` | Place a quote; returns rank and extension outcome |

Notable error codes: `VALIDATION_ERROR`, `INVALID_STATUS`, `NOT_FOUND`, `QUOTE_NOT_LOWER`, `AUCTION_NOT_STARTED`, `AUCTION_CLOSED`, `AUCTION_FORCE_CLOSED`, `UNKNOWN_SUPPLIER`, `REFERENCE_TAKEN`, `INTERNAL_ERROR`.

Full request/response examples: [`API.md`](API.md).

## 7. Frontend design

### 7.1 Information architecture

- **`/` — The floor.** Editorial header, mechanic explainer, live stats, status tabs, search, and a dense auction table. Each row shows reference, lane, lowest quote, current close, forced close, and status, with a live countdown.
- **`/auctions/:id` — Detail.** Auction header and meta, a dark “auction clock” panel, the leaderboard with charges and terms, the quote form, extension rules, shipment facts, and the activity log. The quote form is sticky on wide screens and appears after the leaderboard on mobile with a “Submit a quote” jump link.
- **`/auctions/new` — Create.** Three labelled sections (identity, timeline, extension behaviour) and a live behaviour preview that visualises the headroom and possible extensions before submitting.

### 7.2 State and data

TanStack Query owns server state:
- list: refetch every 15 s, debounced search, `keepPreviousData` while filtering;
- detail: refetch every 6 s **only while active**;
- suppliers: effectively static for the session;
- bid/create mutations invalidate list + detail and surface the outcome in a toast.

React Hook Form uses the same Zod schemas as the API via `zodResolver`. Server field errors are mapped back onto the form. The clock is a shared 1-second tick hook so countdowns stay aligned and only mounted components re-render.

### 7.3 Design language

A warm paper background, deep forest-green ink, amber highlights, and a serif/mono pairing give it the feel of a procurement desk rather than a generic admin template. Dense tables, hairline rules, 4 px radii, custom icons, and no gradients keep it deliberate. Countdowns use tabular numerals. Motion is limited to a page rise, toast entry, and the live pulse; `prefers-reduced-motion` disables it.

## 8. Persistence and schema

Five tables model the auction — `suppliers`, `rfqs`, `auction_configs`, `bids`, `auction_extensions` — plus `activity_log` for the audit timeline. See [`SCHEMA.md`](SCHEMA.md) for columns, constraints, indexes, and the ER diagram.

Key choices:

- **`NUMERIC(14,2)`** for money, with `total_charges` generated by PostgreSQL.
- **`timestamptz`** everywhere; display conversion happens in the browser.
- **`text[]`** for the triggers on an extension, constrained to the known values.
- **`jsonb`** metadata on activity rows for UI detail without schema churn.
- **Foreign keys with `ON DELETE CASCADE`** for auction-owned rows; `bid_id` on extensions is `SET NULL` so history survives.
- **SQL migrations** with an applied-migrations table, no ORM.

## 9. Deployment

Docker Compose defines three services:

| Service | Image | Exposure |
| --- | --- | --- |
| `db` | `postgres:16-alpine` | host `5433` → container `5432`, named volume |
| `api` | multi-stage Node 24 build | host `4000`, waits for DB health |
| `web` | multi-stage build → `nginx:1.27-alpine` | host `8080`, serves SPA and proxies `/api` |

The API container can run migrations and seed on boot (`AUTO_MIGRATE`, `AUTO_SEED`). It shuts down gracefully on `SIGINT`/`SIGTERM`, closing the HTTP server and the pool.

## 10. Security and reliability

Implemented:

- Zod validation on every write; UUID validation on path params; capped search length.
- Parameterised SQL everywhere.
- `helmet` security headers; explicit CORS allowlist.
- 100 KB JSON body limit.
- Central error handler; internal errors are logged but not leaked.
- Database constraints duplicate the important business invariants.
- Health endpoint verifies the database.

Deliberately out of scope for this assignment:

- Authentication, authorisation, supplier identity, bid signing.
- Rate limiting and abuse protection (would sit at the proxy or API edge).
- Secret management beyond environment variables.
- Backups, retention, and PII handling.

## 11. Failure modes

| Failure | Behaviour |
| --- | --- |
| API unreachable | Typed network error; inline retry panel; toast on mutations |
| Concurrent quotes | Row lock serialises; loser re-evaluates and may get `QUOTE_NOT_LOWER` |
| Extension at ceiling | Bid accepted; `EXTENSION_BLOCKED` recorded; close unchanged |
| Client clock wrong | Server uses DB time; stale UI is corrected on the next poll/action |
| Process restart | State lives in Postgres; derived statuses recover immediately |
| Duplicate reference | Unique constraint → `409 REFERENCE_TAKEN` |
| Malformed JSON | Express parser error → central handler |

## 12. Trade-offs and next steps

| Decision | Why | Cost |
| --- | --- | --- |
| Derive status instead of a scheduler | No drift, no jobs, simpler ops | Status changes are only observed on read; acceptable because clients poll |
| Row lock per RFQ | Correctness with minimal machinery | Serialises bids on one hot auction; trivial at this scale |
| SQL + hand-written mapping | Transparent queries, no ORM overhead | More SQL to maintain |
| Polling | Simple, robust, no socket infra | Up to 6 s latency on detail; more requests than push |
| Single `total_charges` split | Matches the assignment’s charge model | No per-charge tax or currency handling |
| Shared Zod package | One contract, fewer mismatches | Couples client and server release versions |

If this grew beyond the assignment: add auth and supplier-scoped bid signing, move to SSE/WebSocket with the same transactional core, add per-auction rate limits, expose an audit export, and introduce pagination plus full-text search indexes.
