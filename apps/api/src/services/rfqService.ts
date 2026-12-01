import type {
  AuctionConfig,
  AuctionStatus,
  AuctionExtensionDto,
  BidDto,
  LeaderboardEntry,
  RfqDetail,
  RfqSummary,
  AuctionListMeta,
  ServiceType,
  Supplier,
  ActivityDto,
  CreateRfqInput,
} from "@gavel/shared";
import { pool, withTransaction } from "../db/pool";
import {
  isInTriggerWindow,
  rankSuppliers,
} from "../domain/auction";
import { HttpError } from "../http/errors";
import { toNumber } from "./format";

interface SummaryRow {
  id: string;
  reference: string;
  name: string;
  origin: string;
  destination: string;
  service_type: ServiceType;
  pickup_date: string;
  currency: string;
  bid_start_at: Date;
  bid_close_at: Date;
  forced_close_at: Date;
  created_at: Date;
  trigger_window_minutes: number;
  extension_minutes: number;
  trigger_on_bid: boolean;
  trigger_on_any_rank_change: boolean;
  trigger_on_l1_change: boolean;
  bid_count: number;
  supplier_count: number;
  extension_count: number;
  lowest_total: string | null;
  lowest_supplier_name: string | null;
  status: AuctionStatus;
  server_time: Date;
}

interface BidRow {
  id: string;
  rfq_id: string;
  supplier_id: string;
  supplier_name: string;
  supplier_code: string;
  freight_charges: string;
  origin_charges: string;
  destination_charges: string;
  total_charges: string;
  transit_days: number;
  validity_days: number;
  notes: string | null;
  submitted_at: Date;
}

interface ExtensionRow {
  id: string;
  from_close_at: Date;
  to_close_at: Date;
  trigger_types: AuctionExtensionDto["triggerTypes"];
  extension_minutes: number;
  bid_id: string | null;
  created_at: Date;
}

interface ActivityRow {
  id: string;
  type: ActivityDto["type"];
  message: string;
  metadata: Record<string, unknown>;
  created_at: Date;
}

const SUMMARY_SELECT = `
  SELECT
    r.id,
    r.reference,
    r.name,
    r.origin,
    r.destination,
    r.service_type,
    to_char(r.pickup_date, 'YYYY-MM-DD') AS pickup_date,
    r.currency,
    r.bid_start_at,
    r.bid_close_at,
    r.forced_close_at,
    r.created_at,
    c.trigger_window_minutes,
    c.extension_minutes,
    c.trigger_on_bid,
    c.trigger_on_any_rank_change,
    c.trigger_on_l1_change,
    COALESCE(b.bid_count, 0)::int AS bid_count,
    COALESCE(b.supplier_count, 0)::int AS supplier_count,
    COALESCE(e.extension_count, 0)::int AS extension_count,
    lb.total_charges AS lowest_total,
    lb.supplier_name AS lowest_supplier_name,
    CASE
      WHEN clock.fetched_at < r.bid_start_at THEN 'SCHEDULED'
      WHEN clock.fetched_at < r.bid_close_at THEN 'ACTIVE'
      WHEN r.bid_close_at >= r.forced_close_at THEN 'FORCE_CLOSED'
      ELSE 'CLOSED'
    END AS status,
    clock.fetched_at AS server_time
  FROM rfqs r
  JOIN auction_configs c ON c.rfq_id = r.id
  CROSS JOIN (SELECT now() AS fetched_at) clock
  LEFT JOIN LATERAL (
    SELECT
      COUNT(*)::int AS bid_count,
      COUNT(DISTINCT supplier_id)::int AS supplier_count
    FROM bids
    WHERE rfq_id = r.id
  ) b ON true
  LEFT JOIN LATERAL (
    SELECT COUNT(*)::int AS extension_count
    FROM auction_extensions
    WHERE rfq_id = r.id
  ) e ON true
  LEFT JOIN LATERAL (
    SELECT bid.total_charges, supplier.name AS supplier_name
    FROM bids bid
    JOIN suppliers supplier ON supplier.id = bid.supplier_id
    WHERE bid.rfq_id = r.id
    ORDER BY bid.total_charges ASC, bid.submitted_at ASC, bid.id ASC
    LIMIT 1
  ) lb ON true
`;

function mapConfig(row: SummaryRow): AuctionConfig {
  return {
    triggerWindowMinutes: row.trigger_window_minutes,
    extensionMinutes: row.extension_minutes,
    triggerOnBid: row.trigger_on_bid,
    triggerOnAnyRankChange: row.trigger_on_any_rank_change,
    triggerOnL1Change: row.trigger_on_l1_change,
  };
}

export function mapSummary(row: SummaryRow): RfqSummary {
  const config = mapConfig(row);
  return {
    id: row.id,
    reference: row.reference,
    name: row.name,
    origin: row.origin,
    destination: row.destination,
    serviceType: row.service_type,
    pickupDate: row.pickup_date,
    currency: row.currency.trim(),
    bidStartAt: row.bid_start_at.toISOString(),
    bidCloseAt: row.bid_close_at.toISOString(),
    forcedCloseAt: row.forced_close_at.toISOString(),
    triggerWindowOpensAt: new Date(
      row.bid_close_at.getTime() - config.triggerWindowMinutes * 60_000,
    ).toISOString(),
    status: row.status,
    config,
    lowestBid: row.lowest_total
      ? {
          totalCharges: toNumber(row.lowest_total),
          supplierName: row.lowest_supplier_name ?? "—",
        }
      : null,
    bidCount: row.bid_count,
    supplierCount: row.supplier_count,
    extensionCount: row.extension_count,
    createdAt: row.created_at.toISOString(),
  };
}

function mapBid(row: BidRow): BidDto {
  return {
    id: row.id,
    rfqId: row.rfq_id,
    supplier: {
      id: row.supplier_id,
      name: row.supplier_name,
      code: row.supplier_code,
    },
    freightCharges: toNumber(row.freight_charges),
    originCharges: toNumber(row.origin_charges),
    destinationCharges: toNumber(row.destination_charges),
    totalCharges: toNumber(row.total_charges),
    transitDays: row.transit_days,
    validityDays: row.validity_days,
    notes: row.notes,
    submittedAt: row.submitted_at.toISOString(),
  };
}

function mapExtension(row: ExtensionRow): AuctionExtensionDto {
  return {
    id: row.id,
    fromCloseAt: row.from_close_at.toISOString(),
    toCloseAt: row.to_close_at.toISOString(),
    triggerTypes: row.trigger_types,
    extensionMinutes: row.extension_minutes,
    bidId: row.bid_id,
    createdAt: row.created_at.toISOString(),
  };
}

function mapActivity(row: ActivityRow): ActivityDto {
  return {
    id: row.id,
    type: row.type,
    message: row.message,
    metadata: row.metadata,
    createdAt: row.created_at.toISOString(),
  };
}

export interface ListFilters {
  status?: AuctionStatus;
  q?: string;
}

export async function listRfqs(
  filters: ListFilters,
): Promise<{ items: RfqSummary[]; meta: AuctionListMeta }> {
  const search = filters.q?.trim() ? `%${filters.q.trim()}%` : null;
  const status = filters.status ?? null;

  const [listResult, metaResult] = await Promise.all([
    pool.query<SummaryRow>(
      `
        WITH base AS (${SUMMARY_SELECT})
        SELECT * FROM base
        WHERE ($1::text IS NULL OR status = $1)
          AND (
            $2::text IS NULL
            OR reference ILIKE $2
            OR name ILIKE $2
            OR origin ILIKE $2
            OR destination ILIKE $2
          )
        ORDER BY
          CASE status
            WHEN 'ACTIVE' THEN 0
            WHEN 'SCHEDULED' THEN 1
            WHEN 'CLOSED' THEN 2
            ELSE 3
          END,
          CASE
            WHEN status IN ('ACTIVE', 'SCHEDULED') THEN bid_close_at
          END ASC NULLS LAST,
          bid_close_at DESC
        LIMIT 200
      `,
      [status, search],
    ),
    pool.query<{
      active_count: number;
      scheduled_count: number;
      closed_count: number;
      force_closed_count: number;
      quotes_on_live: number;
      total_extensions: number;
      closing_within_hour: number;
    }>(
      `
        WITH classified AS (
          SELECT
            id,
            bid_start_at,
            bid_close_at,
            forced_close_at,
            CASE
              WHEN now() < bid_start_at THEN 'SCHEDULED'
              WHEN now() < bid_close_at THEN 'ACTIVE'
              WHEN bid_close_at >= forced_close_at THEN 'FORCE_CLOSED'
              ELSE 'CLOSED'
            END AS status
          FROM rfqs
        )
        SELECT
          COUNT(*) FILTER (WHERE status = 'ACTIVE')::int AS active_count,
          COUNT(*) FILTER (WHERE status = 'SCHEDULED')::int AS scheduled_count,
          COUNT(*) FILTER (WHERE status = 'CLOSED')::int AS closed_count,
          COUNT(*) FILTER (WHERE status = 'FORCE_CLOSED')::int AS force_closed_count,
          (
            SELECT COUNT(*)::int
            FROM bids b
            JOIN classified live ON live.id = b.rfq_id
            WHERE live.status = 'ACTIVE'
          ) AS quotes_on_live,
          (SELECT COUNT(*)::int FROM auction_extensions) AS total_extensions,
          COUNT(*) FILTER (
            WHERE status = 'ACTIVE'
              AND bid_close_at <= now() + interval '1 hour'
          )::int AS closing_within_hour
        FROM classified
      `,
    ),
  ]);

  const counts = metaResult.rows[0] ?? {
    active_count: 0,
    scheduled_count: 0,
    closed_count: 0,
    force_closed_count: 0,
    quotes_on_live: 0,
    total_extensions: 0,
    closing_within_hour: 0,
  };

  return {
    items: listResult.rows.map(mapSummary),
    meta: {
      counts: {
        ACTIVE: counts.active_count,
        SCHEDULED: counts.scheduled_count,
        CLOSED: counts.closed_count,
        FORCE_CLOSED: counts.force_closed_count,
      },
      stats: {
        liveCount: counts.active_count,
        scheduledCount: counts.scheduled_count,
        quotesOnLiveAuctions: counts.quotes_on_live,
        totalExtensions: counts.total_extensions,
        closingWithinHour: counts.closing_within_hour,
      },
    },
  };
}

export async function getRfqDetail(id: string): Promise<RfqDetail> {
  const [summaryResult, bidsResult, extensionsResult, activityResult] =
    await Promise.all([
      pool.query<SummaryRow>(`${SUMMARY_SELECT} WHERE r.id = $1`, [id]),
      pool.query<BidRow>(
        `
          SELECT
            b.id, b.rfq_id, b.supplier_id,
            s.name AS supplier_name, s.code AS supplier_code,
            b.freight_charges, b.origin_charges, b.destination_charges,
            b.total_charges, b.transit_days, b.validity_days, b.notes,
            b.submitted_at
          FROM bids b
          JOIN suppliers s ON s.id = b.supplier_id
          WHERE b.rfq_id = $1
          ORDER BY b.total_charges ASC, b.submitted_at ASC, b.id ASC
        `,
        [id],
      ),
      pool.query<ExtensionRow>(
        `
          SELECT id, from_close_at, to_close_at, trigger_types,
                 extension_minutes, bid_id, created_at
          FROM auction_extensions
          WHERE rfq_id = $1
          ORDER BY created_at DESC
        `,
        [id],
      ),
      pool.query<ActivityRow>(
        `
          SELECT id, type, message, metadata, created_at
          FROM activity_log
          WHERE rfq_id = $1
          ORDER BY created_at DESC, id DESC
          LIMIT 100
        `,
        [id],
      ),
    ]);

  const summaryRow = summaryResult.rows[0];
  if (!summaryRow) throw new HttpError(404, "NOT_FOUND", "Auction not found");

  const summary = mapSummary(summaryRow);
  const bids = bidsResult.rows.map(mapBid);
  const bidById = new Map(bids.map((bid) => [bid.id, bid]));
  const rankings = rankSuppliers(
    bids.map((bid) => ({
      id: bid.id,
      supplierId: bid.supplier.id,
      totalCharges: bid.totalCharges,
      submittedAt: new Date(bid.submittedAt),
    })),
  );

  const leaderboard: LeaderboardEntry[] = rankings.map((ranking) => {
    const best = bidById.get(ranking.bestBidId);
    if (!best) throw new Error("Ranking referenced a missing bid");
    return {
      rank: ranking.rank,
      supplier: best.supplier,
      totalCharges: best.totalCharges,
      freightCharges: best.freightCharges,
      originCharges: best.originCharges,
      destinationCharges: best.destinationCharges,
      transitDays: best.transitDays,
      validityDays: best.validityDays,
      placedAt: best.submittedAt,
      bidCount: ranking.bidCount,
      isLeader: ranking.rank === 1,
    };
  });

  const serverTime = summaryRow.server_time;
  const canBid =
    summary.status === "ACTIVE" &&
    serverTime < summaryRow.bid_close_at &&
    serverTime < summaryRow.forced_close_at;

  let bidBlockedReason: string | null = null;
  if (summary.status === "SCHEDULED") {
    bidBlockedReason = "Bidding has not opened yet.";
  } else if (summary.status === "CLOSED") {
    bidBlockedReason = "Bidding closed at the close time.";
  } else if (summary.status === "FORCE_CLOSED") {
    bidBlockedReason = "Bidding closed at the forced close time.";
  } else if (!canBid) {
    bidBlockedReason = "Bidding is currently unavailable.";
  }

  return {
    ...summary,
    lowestBid: leaderboard[0]
      ? {
          totalCharges: leaderboard[0].totalCharges,
          supplierName: leaderboard[0].supplier.name,
        }
      : null,
    bids,
    leaderboard,
    extensions: extensionsResult.rows.map(mapExtension),
    activity: activityResult.rows.map(mapActivity),
    serverTime: serverTime.toISOString(),
    canBid,
    bidBlockedReason,
    isInTriggerWindow: isInTriggerWindow(
      serverTime,
      summaryRow.bid_close_at,
      summary.config.triggerWindowMinutes,
    ),
  };
}

export async function createRfq(input: CreateRfqInput): Promise<RfqDetail> {
  const reference = input.reference.trim().toUpperCase();
  const currency = "INR";

  let id: string;
  try {
    id = await withTransaction(async (client) => {
      const inserted = await client.query<{ id: string }>(
        `
          INSERT INTO rfqs (
            reference, name, origin, destination, service_type, pickup_date,
            currency, bid_start_at, bid_close_at, forced_close_at
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
          RETURNING id
        `,
        [
          reference,
          input.name,
          input.origin,
          input.destination,
          input.serviceType,
          input.pickupDate,
          currency,
          input.bidStartAt,
          input.bidCloseAt,
          input.forcedCloseAt,
        ],
      );

      const rfqId = inserted.rows[0]?.id;
      if (!rfqId) throw new Error("RFQ insert returned no row");

      await client.query(
        `
          INSERT INTO auction_configs (
            rfq_id, trigger_window_minutes, extension_minutes,
            trigger_on_bid, trigger_on_any_rank_change, trigger_on_l1_change
          )
          VALUES ($1, $2, $3, $4, $5, $6)
        `,
        [
          rfqId,
          input.triggerWindowMinutes,
          input.extensionMinutes,
          input.triggerOnBid,
          input.triggerOnAnyRankChange,
          input.triggerOnL1Change,
        ],
      );

      await client.query(
        `
          INSERT INTO activity_log (rfq_id, type, message, metadata)
          VALUES ($1, 'RFQ_CREATED', $2, $3::jsonb)
        `,
        [
          rfqId,
          `Auction published with a ${input.triggerWindowMinutes}-minute trigger window and ${input.extensionMinutes}-minute extensions.`,
          JSON.stringify({
            triggerWindowMinutes: input.triggerWindowMinutes,
            extensionMinutes: input.extensionMinutes,
            triggerOnBid: input.triggerOnBid,
            triggerOnAnyRankChange: input.triggerOnAnyRankChange,
            triggerOnL1Change: input.triggerOnL1Change,
            currency,
          }),
        ],
      );

      return rfqId;
    });
  } catch (error) {
    if (isPgError(error, "23505")) {
      throw new HttpError(
        409,
        "REFERENCE_TAKEN",
        "That RFQ reference is already in use.",
        { reference: "Choose a unique reference" },
      );
    }
    throw error;
  }

  return getRfqDetail(id);
}

export async function listSuppliers(): Promise<Supplier[]> {
  const { rows } = await pool.query<Supplier>(
    "SELECT id, name, code FROM suppliers ORDER BY name ASC",
  );
  return rows;
}

function isPgError(error: unknown, code: string): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === code
  );
}

export function assertActiveForBidding(
  status: AuctionStatus,
  serverTime: Date,
  bidCloseAt: Date,
  forcedCloseAt: Date,
): void {
  if (status === "SCHEDULED") {
    throw new HttpError(
      409,
      "AUCTION_NOT_STARTED",
      "This auction has not opened for bidding yet.",
    );
  }
  if (serverTime >= forcedCloseAt) {
    throw new HttpError(
      409,
      "AUCTION_FORCE_CLOSED",
      "The forced close time has passed; bidding is over.",
    );
  }
  if (serverTime >= bidCloseAt) {
    throw new HttpError(
      409,
      "AUCTION_CLOSED",
      "Bidding closed for this auction.",
    );
  }
}
