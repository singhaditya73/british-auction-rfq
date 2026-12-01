-- Gavel · initial schema
-- All timestamps are timezone-aware and stored in UTC. Money is stored as
-- exact NUMERIC so totals never drift through floating point arithmetic.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE suppliers (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL UNIQUE,
  code        text NOT NULL UNIQUE,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE rfqs (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference        text NOT NULL UNIQUE,
  name             text NOT NULL,
  origin           text NOT NULL,
  destination      text NOT NULL,
  service_type     text NOT NULL
                     CHECK (service_type IN ('FTL', 'PTL', 'AIR', 'RAIL')),
  pickup_date      date NOT NULL,
  currency         char(3) NOT NULL DEFAULT 'INR',
  bid_start_at     timestamptz NOT NULL,
  bid_close_at     timestamptz NOT NULL,
  forced_close_at  timestamptz NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT rfq_reference_format
    CHECK (reference ~ '^[A-Z0-9][A-Z0-9._-]{2,31}$'),
  CONSTRAINT rfq_start_before_close
    CHECK (bid_start_at < bid_close_at),
  -- Equality is allowed at runtime: an extension that hits the ceiling sets
  -- bid_close_at == forced_close_at. Creation validates strict inequality.
  CONSTRAINT rfq_close_never_after_forced
    CHECK (bid_close_at <= forced_close_at)
);

CREATE TABLE auction_configs (
  rfq_id                      uuid PRIMARY KEY REFERENCES rfqs(id) ON DELETE CASCADE,
  trigger_window_minutes      integer NOT NULL
                                CHECK (trigger_window_minutes BETWEEN 1 AND 1440),
  extension_minutes           integer NOT NULL
                                CHECK (extension_minutes BETWEEN 1 AND 1440),
  trigger_on_bid              boolean NOT NULL DEFAULT true,
  trigger_on_any_rank_change  boolean NOT NULL DEFAULT true,
  trigger_on_l1_change        boolean NOT NULL DEFAULT true,
  created_at                  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT auction_config_needs_trigger
    CHECK (trigger_on_bid OR trigger_on_any_rank_change OR trigger_on_l1_change)
);

CREATE TABLE bids (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rfq_id               uuid NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
  supplier_id          uuid NOT NULL REFERENCES suppliers(id),
  freight_charges      numeric(14, 2) NOT NULL CHECK (freight_charges >= 0),
  origin_charges       numeric(14, 2) NOT NULL CHECK (origin_charges >= 0),
  destination_charges  numeric(14, 2) NOT NULL CHECK (destination_charges >= 0),
  total_charges        numeric(14, 2) NOT NULL
                         GENERATED ALWAYS AS (
                           freight_charges + origin_charges + destination_charges
                         ) STORED,
  transit_days         integer NOT NULL CHECK (transit_days BETWEEN 1 AND 60),
  validity_days        integer NOT NULL CHECK (validity_days BETWEEN 1 AND 365),
  notes                text,
  submitted_at         timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX bids_by_rfq_and_price
  ON bids (rfq_id, total_charges ASC, submitted_at ASC);
CREATE INDEX bids_by_supplier ON bids (supplier_id);

CREATE TABLE auction_extensions (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rfq_id             uuid NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
  bid_id             uuid REFERENCES bids(id) ON DELETE SET NULL,
  trigger_types      text[] NOT NULL,
  from_close_at      timestamptz NOT NULL,
  to_close_at        timestamptz NOT NULL,
  extension_minutes  integer NOT NULL CHECK (extension_minutes > 0),
  created_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT extension_moves_forward CHECK (to_close_at > from_close_at),
  CONSTRAINT extension_has_valid_triggers
    CHECK (
      cardinality(trigger_types) > 0
      AND trigger_types <@ ARRAY[
        'BID_RECEIVED', 'ANY_RANK_CHANGE', 'L1_RANK_CHANGE'
      ]::text[]
    )
);

CREATE INDEX extensions_by_rfq ON auction_extensions (rfq_id, created_at DESC);

CREATE TABLE activity_log (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rfq_id      uuid NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
  type        text NOT NULL CHECK (
                type IN (
                  'RFQ_CREATED', 'BID_PLACED',
                  'AUCTION_EXTENDED', 'EXTENSION_BLOCKED'
                )
              ),
  message     text NOT NULL,
  metadata    jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX activity_by_rfq ON activity_log (rfq_id, created_at DESC);
