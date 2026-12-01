# Database Schema

PostgreSQL 16. The canonical DDL is [`apps/api/migrations/001_init.sql`](../apps/api/migrations/001_init.sql); this document explains the model and the reasoning behind it.

## Entity–relationship diagram

```mermaid
erDiagram
    SUPPLIERS ||--o{ BIDS : submits
    RFQS ||--|| AUCTION_CONFIGS : has
    RFQS ||--o{ BIDS : receives
    RFQS ||--o{ AUCTION_EXTENSIONS : records
    RFQS ||--o{ ACTIVITY_LOG : records
    BIDS ||--o{ AUCTION_EXTENSIONS : triggers

    SUPPLIERS {
        uuid id PK
        text name UK
        text code UK
        timestamptz created_at
    }

    RFQS {
        uuid id PK
        text reference UK
        text name
        text origin
        text destination
        text service_type
        date pickup_date
        char3 currency
        timestamptz bid_start_at
        timestamptz bid_close_at
        timestamptz forced_close_at
        timestamptz created_at
        timestamptz updated_at
    }

    AUCTION_CONFIGS {
        uuid rfq_id PK
        int trigger_window_minutes
        int extension_minutes
        boolean trigger_on_bid
        boolean trigger_on_any_rank_change
        boolean trigger_on_l1_change
        timestamptz created_at
    }

    BIDS {
        uuid id PK
        uuid rfq_id FK
        uuid supplier_id FK
        numeric freight_charges
        numeric origin_charges
        numeric destination_charges
        numeric total_charges
        int transit_days
        int validity_days
        text notes
        timestamptz submitted_at
    }

    AUCTION_EXTENSIONS {
        uuid id PK
        uuid rfq_id FK
        uuid bid_id FK
        text_array trigger_types
        timestamptz from_close_at
        timestamptz to_close_at
        int extension_minutes
        timestamptz created_at
    }

    ACTIVITY_LOG {
        uuid id PK
        uuid rfq_id FK
        text type
        text message
        jsonb metadata
        timestamptz created_at
    }
```

## Design principles

1. **The database owns invariants, not just storage.** Time ordering, non-negative money, the forced-close ceiling, valid trigger values, and valid activity types are enforced with `CHECK` constraints. Application bugs cannot silently invent invalid states.
2. **The auction is the aggregate root.** Bids, config, extensions, and activity are all owned by an RFQ and cascade with it.
3. **Store facts, derive state.** `bid_close_at` is stored because extensions mutate it. `ACTIVE`/`CLOSED`/`FORCE_CLOSED` is derived from timestamps at read time, so it cannot go stale.
4. **Money is exact.** All charges are `NUMERIC(14,2)`; the total is a generated column, never recomputed by the API.
5. **Time is unambiguous.** All timestamps are `timestamptz`, written from PostgreSQL `now()` where the decision matters, and transported as ISO-8601 UTC.

## Tables

### `suppliers`

The carrier directory shown in the quote form. Small, stable reference data for this build.

| Column | Type | Constraints / notes |
| --- | --- | --- |
| `id` | `uuid` | PK, `gen_random_uuid()` |
| `name` | `text` | `NOT NULL`, `UNIQUE` |
| `code` | `text` | `NOT NULL`, `UNIQUE`; used as the avatar monogram |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

### `rfqs`

One row per auction. `bid_close_at` is the **current, mutable** close; `forced_close_at` is the immutable ceiling.

| Column | Type | Constraints / notes |
| --- | --- | --- |
| `id` | `uuid` | PK |
| `reference` | `text` | `NOT NULL`, `UNIQUE`, `^[A-Z0-9][A-Z0-9._-]{2,31}$` (uppercased by the API) |
| `name` | `text` | `NOT NULL` |
| `origin`, `destination` | `text` | `NOT NULL` |
| `service_type` | `text` | `CHECK IN ('FTL','PTL','AIR','RAIL')` |
| `pickup_date` | `date` | `NOT NULL`; date-only, formatted in the browser |
| `currency` | `char(3)` | `DEFAULT 'INR'` |
| `bid_start_at` | `timestamptz` | `NOT NULL` |
| `bid_close_at` | `timestamptz` | `NOT NULL`; current close, moved by accepted extensions |
| `forced_close_at` | `timestamptz` | `NOT NULL`; absolute ceiling |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

Constraints:

- `rfq_start_before_close`: `bid_start_at < bid_close_at`.
- `rfq_close_never_after_forced`: `bid_close_at <= forced_close_at`.
  Equality is allowed **only** because a clamped extension produces `close = forced`. Creation validates strict `forced > close` in the shared Zod schema.
- `rfq_reference_format`: uppercase alphanumeric start, then letters/numbers/dot/dash/underscore.

### `auction_configs`

Separate from `rfqs` because these are the auction’s extension rules, not lane facts. One-to-one with `rfqs`.

| Column | Type | Constraints / notes |
| --- | --- | --- |
| `rfq_id` | `uuid` | PK, FK → `rfqs(id)` `ON DELETE CASCADE` |
| `trigger_window_minutes` | `integer` | `CHECK BETWEEN 1 AND 1440` — the `X` in the brief |
| `extension_minutes` | `integer` | `CHECK BETWEEN 1 AND 1440` — the `Y` in the brief |
| `trigger_on_bid` | `boolean` | `DEFAULT true` |
| `trigger_on_any_rank_change` | `boolean` | `DEFAULT true` |
| `trigger_on_l1_change` | `boolean` | `DEFAULT true` |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

Constraint `auction_config_needs_trigger` requires at least one trigger to be armed.

### `bids`

Every submission is kept. The leaderboard’s “best per supplier” view is derived from these rows.

| Column | Type | Constraints / notes |
| --- | --- | --- |
| `id` | `uuid` | PK |
| `rfq_id` | `uuid` | FK → `rfqs(id)` `ON DELETE CASCADE` |
| `supplier_id` | `uuid` | FK → `suppliers(id)` |
| `freight_charges` | `numeric(14,2)` | `CHECK >= 0` |
| `origin_charges` | `numeric(14,2)` | `CHECK >= 0` |
| `destination_charges` | `numeric(14,2)` | `CHECK >= 0` |
| `total_charges` | `numeric(14,2)` | **Generated always as** `freight + origin + destination`, stored |
| `transit_days` | `integer` | `CHECK BETWEEN 1 AND 60` |
| `validity_days` | `integer` | `CHECK BETWEEN 1 AND 365` |
| `notes` | `text` | nullable, capped by the API schema |
| `submitted_at` | `timestamptz` | `NOT NULL DEFAULT now()`; actual insert time |

Indexes:

- `bids_by_rfq_and_price (rfq_id, total_charges ASC, submitted_at ASC)` — ranking and “lowest quote” lookups.
- `bids_by_supplier (supplier_id)` — supplier history.

The “strictly lower than own best” rule is **not** a table constraint because it is relative to a supplier’s history and must be checked under the auction lock. The API enforces it transactionally.

### `auction_extensions`

One row per successful extension. This is the durable evidence behind the moving close time.

| Column | Type | Constraints / notes |
| --- | --- | --- |
| `id` | `uuid` | PK |
| `rfq_id` | `uuid` | FK → `rfqs(id)` `ON DELETE CASCADE` |
| `bid_id` | `uuid` | FK → `bids(id)` `ON DELETE SET NULL`; the bid that triggered it |
| `trigger_types` | `text[]` | non-empty subset of `BID_RECEIVED`, `ANY_RANK_CHANGE`, `L1_RANK_CHANGE` |
| `from_close_at` | `timestamptz` | close before the extension |
| `to_close_at` | `timestamptz` | close after; `CHECK to_close_at > from_close_at` |
| `extension_minutes` | `integer` | actual minutes added (may be less than `Y` at the ceiling) |
| `created_at` | `timestamptz` | event time |

Index: `extensions_by_rfq (rfq_id, created_at DESC)` for the detail history.

A blocked extension is **not** written here, because no time was added. It is written to `activity_log` as `EXTENSION_BLOCKED` with the matched triggers and the forced close.

### `activity_log`

An append-only timeline for the UI. It intentionally duplicates some facts (message text, trigger metadata) so the audit remains readable even if presentation changes.

| Column | Type | Constraints / notes |
| --- | --- | --- |
| `id` | `uuid` | PK |
| `rfq_id` | `uuid` | FK → `rfqs(id)` `ON DELETE CASCADE` |
| `type` | `text` | `CHECK IN ('RFQ_CREATED','BID_PLACED','AUCTION_EXTENDED','EXTENSION_BLOCKED')` |
| `message` | `text` | human-readable, server-generated |
| `metadata` | `jsonb` | `DEFAULT '{}'`; e.g. `fromCloseAt`, `toCloseAt`, `triggerTypes`, `supplierRank` |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

Index: `activity_by_rfq (rfq_id, created_at DESC)`.

The metadata shapes by type:

```jsonc
// BID_PLACED
{ "bidId": "...", "supplierId": "...", "supplierName": "Safexpress",
  "totalCharges": 52100, "currency": "INR", "supplierRank": 1,
  "previousRank": 2, "triggerTypes": ["BID_RECEIVED"], "extended": true }

// AUCTION_EXTENDED
{ "extensionId": "...", "bidId": "...", "fromCloseAt": "...",
  "toCloseAt": "...", "triggerTypes": ["BID_RECEIVED","L1_RANK_CHANGE"],
  "extensionMinutes": 5 }

// EXTENSION_BLOCKED
{ "bidId": "...", "supplierName": "...", "forcedCloseAt": "...",
  "triggerTypes": ["BID_RECEIVED"] }
```

## Derived data

| Value | How it is produced |
| --- | --- |
| Auction status | `CASE` over `now()`, `bid_start_at`, `bid_close_at`, `forced_close_at` |
| Trigger-window open | `now() >= bid_close_at - trigger_window_minutes` and `now() < bid_close_at` |
| Lowest bid | `ORDER BY total_charges, submitted_at, id LIMIT 1` |
| Leaderboard | Best bid per supplier, sorted by the same order |
| Bid/supplier counts | `COUNT(*)`, `COUNT(DISTINCT supplier_id)` |
| Extension count | `COUNT(*) FROM auction_extensions` |
| Total charges | Generated column |

No materialised views or caches are used. The dataset is small and the queries are indexed; correctness is more valuable than precomputation here.

## Transaction boundaries

**Create RFQ:** insert `rfqs` → insert `auction_configs` → insert `RFQ_CREATED` activity → commit. If any step fails, no partial auction exists. A unique violation on `reference` is mapped to `409 REFERENCE_TAKEN`.

**Place bid:** the transaction described in the HLD. In order:

1. `SELECT … FOR UPDATE OF r` on the RFQ.
2. Validate status and time against the locked row’s `now()`.
3. Validate supplier and monotonic price.
4. Insert the bid.
5. Re-rank and evaluate triggers.
6. Update `rfqs.bid_close_at` and insert the extension when time moved.
7. Insert the activity entries.
8. Commit.

All steps share one transaction, so the visible close and the extension record can never disagree.

## Migration strategy

- Plain SQL files in `apps/api/migrations`, applied in filename order.
- `schema_migrations` tracks the applied filenames and timestamps.
- `runMigrations()` runs on API boot by default (`AUTO_MIGRATE=true` in Docker) and via `pnpm db:migrate`.
- Every statement is additive or guarded (`CREATE EXTENSION IF NOT EXISTS`, `CREATE TABLE`); the first migration is the baseline.
- Seed data is separate from migrations and is idempotent unless `--reset` is passed.

## Representative queries

**Lowest quote per auction** (used by the list):

```sql
SELECT b.total_charges, s.name
FROM bids b
JOIN suppliers s ON s.id = b.supplier_id
WHERE b.rfq_id = $1
ORDER BY b.total_charges ASC, b.submitted_at ASC, b.id ASC
LIMIT 1;
```

**Best quote per supplier** (the leaderboard SQL is assembled in the API from a single ordered fetch; conceptually):

```sql
SELECT DISTINCT ON (supplier_id)
       supplier_id, total_charges, submitted_at
FROM bids
WHERE rfq_id = $1
ORDER BY supplier_id, total_charges ASC, submitted_at ASC, id ASC;
```

**Extensions with their originating bid**:

```sql
SELECT e.*, b.supplier_id, b.total_charges
FROM auction_extensions e
LEFT JOIN bids b ON b.id = e.bid_id
WHERE e.rfq_id = $1
ORDER BY e.created_at DESC;
```

## Data integrity checklist

- [x] Timestamps timezone-aware, server-generated where decisions occur.
- [x] Money exact and non-negative.
- [x] Close never after forced close.
- [x] Extension always moves forward and has ≥1 valid trigger.
- [x] At least one trigger armed per auction.
- [x] Foreign keys with deliberate cascade behaviour.
- [x] Unique auction reference.
- [x] Deterministic ranking ties.
- [x] Bid + extension + activity committed atomically.
- [x] Read paths indexed for the list/detail queries.
