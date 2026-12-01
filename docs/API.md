# API Reference

Base URL: `/api` in the browser (proxied by Vite or nginx). The API listens on `:4000` in Docker/dev.

All success responses wrap the payload in `data`; the list endpoint adds `meta`. All errors use:

```json
{
  "error": {
    "code": "QUOTE_NOT_LOWER",
    "message": "Your new quote must be lower than your previous quote of ₹51,500.",
    "details": { "forcedCloseAt": "..." }
  }
}
```

`details` is present for validation failures (a `field → message` map) and select domain errors.

## Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/health` | Liveness + database check |
| `GET` | `/suppliers` | Carrier directory |
| `GET` | `/rfqs` | List auctions, optional filters |
| `POST` | `/rfqs` | Create an auction |
| `GET` | `/rfqs/:id` | Auction detail |
| `POST` | `/rfqs/:id/bids` | Submit a quote |

---

## `GET /health`

```json
{
  "data": {
    "status": "ok",
    "database": "up",
    "time": "2026-12-01T19:39:32.991Z"
  }
}
```

---

## `GET /suppliers`

```json
{
  "data": [
    { "id": "8570d6f5-ba2a-48ae-a219-1cb8c3d099a3", "name": "Safexpress", "code": "SFX" },
    { "id": "12d9446f-9d9a-4b71-933a-6fbb619d8b95", "name": "Gati KWE", "code": "GAT" }
  ]
}
```

---

## `GET /rfqs`

Query parameters:

| Name | Type | Notes |
| --- | --- | --- |
| `status` | `SCHEDULED \| ACTIVE \| CLOSED \| FORCE_CLOSED` | Optional; case-insensitive |
| `q` | string | Optional; matches reference, name, origin, destination; max 100 chars |

```json
{
  "data": [
    {
      "id": "3d0a9c32-5aa2-4c87-8080-c0e2bf6b7605",
      "reference": "RFQ-2609-014",
      "name": "Q3 FMCG replenishment",
      "origin": "Mumbai",
      "destination": "Delhi",
      "serviceType": "FTL",
      "pickupDate": "2026-12-04",
      "currency": "INR",
      "bidStartAt": "2026-12-01T17:09:24.286Z",
      "bidCloseAt": "2026-12-01T19:47:24.286Z",
      "forcedCloseAt": "2026-12-01T20:27:24.286Z",
      "triggerWindowOpensAt": "2026-12-01T19:37:24.286Z",
      "status": "ACTIVE",
      "config": {
        "triggerWindowMinutes": 10,
        "extensionMinutes": 5,
        "triggerOnBid": true,
        "triggerOnAnyRankChange": true,
        "triggerOnL1Change": true
      },
      "lowestBid": { "totalCharges": 52100, "supplierName": "Safexpress" },
      "bidCount": 5,
      "supplierCount": 4,
      "extensionCount": 1,
      "createdAt": "2026-12-01T15:39:24.286Z"
    }
  ],
  "meta": {
    "counts": { "ACTIVE": 3, "SCHEDULED": 2, "CLOSED": 1, "FORCE_CLOSED": 1 },
    "stats": {
      "liveCount": 3,
      "scheduledCount": 2,
      "quotesOnLiveAuctions": 15,
      "totalExtensions": 3,
      "closingWithinHour": 1
    }
  }
}
```

Ordering: active first (soonest close), then scheduled (soonest start), then closed/force-closed. Capped at 200 rows.

Errors: `400 INVALID_STATUS`.

---

## `POST /rfqs`

Body (`createRfqSchema`):

```json
{
  "name": "Q3 FMCG replenishment",
  "reference": "RFQ-2609-014",
  "origin": "Mumbai",
  "destination": "Delhi",
  "serviceType": "FTL",
  "pickupDate": "2026-12-04",
  "bidStartAt": "2026-12-01T17:09:24.286Z",
  "bidCloseAt": "2026-12-01T19:47:24.286Z",
  "forcedCloseAt": "2026-12-01T20:27:24.286Z",
  "triggerWindowMinutes": 10,
  "extensionMinutes": 5,
  "triggerOnBid": true,
  "triggerOnAnyRankChange": true,
  "triggerOnL1Change": true
}
```

Rules:

- `forcedCloseAt` must be **strictly later** than `bidCloseAt`.
- `bidCloseAt` must be after `bidStartAt`.
- `triggerWindowMinutes` and `extensionMinutes` are integers 1–1440.
- At least one trigger must be `true`.
- `reference` is normalised to uppercase and must be unique.

Returns `201` with the full detail payload (same shape as `GET /rfqs/:id`).

Errors: `400 VALIDATION_ERROR` with `details`, `409 REFERENCE_TAKEN`.

---

## `GET /rfqs/:id`

Returns the summary plus:

| Field | Meaning |
| --- | --- |
| `bids` | Every submission, sorted by landed total, then time, then id |
| `leaderboard` | Best quote per supplier with `rank` (1 = L1), charges, terms, `bidCount`, `isLeader` |
| `extensions` | Successful extensions, newest first |
| `activity` | Last 100 events, newest first |
| `serverTime` | Authoritative time used for `canBid` |
| `canBid` | `status === ACTIVE` and server time is before both close and forced close |
| `bidBlockedReason` | Human-readable reason when `canBid` is false |
| `isInTriggerWindow` | Server-evaluated trigger-window flag |

```json
{
  "data": {
    "id": "3d0a9c32-5aa2-4c87-8080-c0e2bf6b7605",
    "reference": "RFQ-2609-014",
    "status": "ACTIVE",
    "bidCloseAt": "2026-12-01T19:52:24.286Z",
    "forcedCloseAt": "2026-12-01T20:27:24.286Z",
    "triggerWindowOpensAt": "2026-12-01T19:42:24.286Z",
    "lowestBid": { "totalCharges": 51500, "supplierName": "Gati KWE" },
    "bids": [
      {
        "id": "276e1625-9d6e-441f-bbf6-5dc4e5a8bf0b",
        "rfqId": "3d0a9c32-5aa2-4c87-8080-c0e2bf6b7605",
        "supplier": {
          "id": "12d9446f-9d9a-4b71-933a-6fbb619d8b95",
          "name": "Gati KWE",
          "code": "GAT"
        },
        "freightCharges": 41800,
        "originCharges": 5600,
        "destinationCharges": 4100,
        "totalCharges": 51500,
        "transitDays": 3,
        "validityDays": 16,
        "notes": "Test bid",
        "submittedAt": "2026-12-01T19:39:52.908Z"
      }
    ],
    "leaderboard": [
      {
        "rank": 1,
        "supplier": { "id": "...", "name": "Gati KWE", "code": "GAT" },
        "totalCharges": 51500,
        "freightCharges": 41800,
        "originCharges": 5600,
        "destinationCharges": 4100,
        "transitDays": 3,
        "validityDays": 16,
        "placedAt": "2026-12-01T19:39:52.908Z",
        "bidCount": 2,
        "isLeader": true
      }
    ],
    "extensions": [
      {
        "id": "...",
        "fromCloseAt": "2026-12-01T19:47:24.286Z",
        "toCloseAt": "2026-12-01T19:52:24.286Z",
        "triggerTypes": ["BID_RECEIVED", "ANY_RANK_CHANGE", "L1_RANK_CHANGE"],
        "extensionMinutes": 5,
        "bidId": "...",
        "createdAt": "2026-12-01T19:39:52.909Z"
      }
    ],
    "activity": [
      {
        "id": "...",
        "type": "AUCTION_EXTENDED",
        "message": "Bid close extended by 5 minutes: a bid landed inside the trigger window, the supplier ranking changed and L1 changed hands.",
        "metadata": {
          "fromCloseAt": "2026-12-01T19:47:24.286Z",
          "toCloseAt": "2026-12-01T19:52:24.286Z",
          "triggerTypes": ["BID_RECEIVED", "ANY_RANK_CHANGE", "L1_RANK_CHANGE"],
          "extensionMinutes": 5
        },
        "createdAt": "2026-12-01T19:39:52.909Z"
      }
    ],
    "serverTime": "2026-12-01T19:39:52.980Z",
    "canBid": true,
    "bidBlockedReason": null,
    "isInTriggerWindow": true
  }
}
```

Errors: `400 INVALID_ID`, `404 NOT_FOUND`.

---

## `POST /rfqs/:id/bids`

Body (`placeBidSchema`):

```json
{
  "supplierId": "12d9446f-9d9a-4b71-933a-6fbb619d8b95",
  "freightCharges": 41800,
  "originCharges": 5600,
  "destinationCharges": 4100,
  "transitDays": 3,
  "validityDays": 16,
  "notes": "Includes GPS tracking"
}
```

- `supplierId` must be an existing supplier UUID.
- Charges are non-negative; landed total must be > 0.
- Transit 1–60 days; validity 1–365 days; notes ≤ 500 chars.
- The quote must beat that supplier’s own previous best.

Response `201`:

```json
{
  "data": {
    "bid": {
      "id": "276e1625-9d6e-441f-bbf6-5dc4e5a8bf0b",
      "rfqId": "3d0a9c32-5aa2-4c87-8080-c0e2bf6b7605",
      "supplier": { "id": "...", "name": "Gati KWE", "code": "GAT" },
      "freightCharges": 41800,
      "originCharges": 5600,
      "destinationCharges": 4100,
      "totalCharges": 51500,
      "transitDays": 3,
      "validityDays": 16,
      "notes": "Test bid",
      "submittedAt": "2026-12-01T19:39:52.908Z"
    },
    "supplierRank": 1,
    "extension": {
      "extended": true,
      "reasons": ["BID_RECEIVED", "ANY_RANK_CHANGE", "L1_RANK_CHANGE"],
      "fromCloseAt": "2026-12-01T19:47:24.286Z",
      "toCloseAt": "2026-12-01T19:52:24.286Z",
      "cappedByForcedClose": false
    },
    "serverTime": "2026-12-01T19:39:52.908Z"
  }
}
```

Inspect `extension` to know whether time moved:

| Case | `extended` | `cappedByForcedClose` |
| --- | --- | --- |
| Trigger did not match / outside window | `false` | `false` |
| Trigger matched and time added | `true` | `false` |
| Trigger matched but close already at forced close | `false` | `true` |

Errors:

| Status | Code | When |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR` | Invalid body (`details` maps fields) |
| `400` | `INVALID_ID` | Non-UUID auction id |
| `400` | `UNKNOWN_SUPPLIER` | Supplier id not in directory |
| `404` | `NOT_FOUND` | Auction does not exist |
| `409` | `AUCTION_NOT_STARTED` | Before `bid_start_at` |
| `409` | `AUCTION_CLOSED` | At/after current close (and close < forced) |
| `409` | `AUCTION_FORCE_CLOSED` | At/after forced close |
| `409` | `QUOTE_NOT_LOWER` | Total not strictly below own previous best |

## HTTP semantics

- `201` for created RFQs and bids.
- `4xx` errors are safe to show to users; messages are intentional.
- `500` errors are generic (`Something went wrong on our side.`); details go to the server log.
- `POST` bodies are capped at 100 KB and must be JSON.
- CORS is an explicit allowlist (`CORS_ORIGIN`, comma-separated).
