import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  keepPreviousData,
  useQuery,
} from "@tanstack/react-query";
import type { AuctionStatus, RfqSummary } from "@gavel/shared";
import { api } from "../lib/api";
import { useDebouncedValue } from "../lib/useDebouncedValue";
import { useNow } from "../lib/useNow";
import {
  formatDate,
  formatDateTimeShort,
  formatMoney,
  formatRelative,
  formatTime,
  pluralize,
} from "../lib/format";
import { cn } from "../lib/cn";
import { Countdown } from "../components/Countdown";
import { EmptyState, SupplierAvatar } from "../components/EmptyState";
import { StatusPill } from "../components/StatusPill";
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  PlusIcon,
  SearchIcon,
  ShieldIcon,
  XIcon,
} from "../components/Icons";

type StatusFilter = AuctionStatus | "ALL";

const tabs: Array<{ value: StatusFilter; label: string }> = [
  { value: "ALL", label: "All auctions" },
  { value: "ACTIVE", label: "Live" },
  { value: "SCHEDULED", label: "Scheduled" },
  { value: "CLOSED", label: "Closed" },
  { value: "FORCE_CLOSED", label: "Force-closed" },
];

export function AuctionsPage() {
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search.trim(), 320);
  const now = useNow();

  const query = useQuery({
    queryKey: ["auctions", status, debouncedSearch],
    queryFn: () =>
      api.listAuctions({
        ...(status === "ALL" ? {} : { status }),
        ...(debouncedSearch ? { q: debouncedSearch } : {}),
      }),
    placeholderData: keepPreviousData,
    refetchInterval: 15_000,
  });

  const auctions = query.data?.data ?? [];
  const meta = query.data?.meta;
  const totalCount = meta
    ? Object.values(meta.counts).reduce((sum, count) => sum + count, 0)
    : 0;

  const counts = useMemo<Record<StatusFilter, number>>(
    () => ({
      ALL: totalCount,
      ACTIVE: meta?.counts.ACTIVE ?? 0,
      SCHEDULED: meta?.counts.SCHEDULED ?? 0,
      CLOSED: meta?.counts.CLOSED ?? 0,
      FORCE_CLOSED: meta?.counts.FORCE_CLOSED ?? 0,
    }),
    [meta, totalCount],
  );

  return (
    <div className="page-enter">
      <section className="shell pt-10 sm:pt-14">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_330px] lg:items-end">
          <div>
            <p className="eyebrow">Sourcing floor · British reverse auction</p>
            <h1 className="mt-3 max-w-[640px] font-serif text-[46px] leading-[0.98] tracking-[-0.015em] text-ink sm:text-[58px]">
              British auctions
            </h1>
            <p className="mt-4 max-w-[560px] text-pretty text-[14px] leading-[1.65] text-ink-soft">
              Suppliers compete in the open by lowering their landed price.
              Activity near the close adds time — never beyond the forced close.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link to="/auctions/new" className="btn btn-primary">
                <PlusIcon className="size-3.5" />
                Open a new auction
              </Link>
              <a href="#floor" className="btn btn-secondary">
                View the floor
                <ArrowRightIcon className="size-3.5" />
              </a>
            </div>
          </div>

          <div className="border border-line bg-surface/70 p-4 lg:mb-1">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <span className="eyebrow">The mechanic</span>
              <ShieldIcon className="size-3.5 text-muted" />
            </div>
            <ol className="divide-y divide-line">
              {[
                ["01", "Quotes move down", "Suppliers can undercut their own best price, openly."],
                ["02", "Late bids add time", "A trigger in the window pushes the close by Y minutes."],
                ["03", "Ceiling is absolute", "Every extension is clamped at the forced close."],
              ].map(([index, title, copy]) => (
                <li key={index} className="flex gap-3 py-2.5 last:pb-0">
                  <span className="mt-[1px] font-mono text-[9px] text-amber">
                    {index}
                  </span>
                  <div>
                    <p className="text-[12px] font-semibold text-ink">{title}</p>
                    <p className="mt-0.5 text-[11px] leading-4 text-muted">{copy}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section className="shell mt-10" aria-label="Auction activity summary">
        <div className="grid grid-cols-2 border-y border-line bg-surface/50 sm:grid-cols-4">
          <StatCell
            cell={1}
            index="01"
            label="Live auctions"
            value={meta ? String(meta.stats.liveCount) : "—"}
            note={meta ? pluralize(meta.stats.scheduledCount, "scheduled") : ""}
          />
          <StatCell
            cell={2}
            index="02"
            label="Quotes on the floor"
            value={meta ? String(meta.stats.quotesOnLiveAuctions) : "—"}
            note="Across live auctions"
          />
          <StatCell
            cell={3}
            index="03"
            label="Extensions triggered"
            value={meta ? String(meta.stats.totalExtensions) : "—"}
            note="All time"
          />
          <StatCell
            cell={4}
            index="04"
            label="Closing within the hour"
            value={meta ? String(meta.stats.closingWithinHour) : "—"}
            note="Watch the trigger windows"
          />
        </div>
      </section>

      <section id="floor" className="shell mt-10 scroll-mt-24">
        <div className="flex flex-col gap-4 border-b border-line pb-0">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-serif text-[30px] leading-none text-ink">
                The floor
              </h2>
              <p className="mt-1.5 text-[12px] text-muted">
                {query.isLoading
                  ? "Loading auctions…"
                  : `${pluralize(auctions.length, "auction")} shown · newest activity first`}
              </p>
            </div>
            <div className="relative w-full sm:w-[280px]">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search reference, lane or name"
                aria-label="Search auctions"
                className="input h-10 pl-9 pr-8 text-[12.5px]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink"
                  aria-label="Clear search"
                >
                  <XIcon className="size-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex gap-5 overflow-x-auto pb-0" role="tablist" aria-label="Filter auctions">
            {tabs.map((tab) => (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={status === tab.value}
                onClick={() => setStatus(tab.value)}
                className={cn(
                  "relative flex shrink-0 items-baseline gap-1.5 border-b-2 pb-3 text-[12.5px] font-medium transition-colors",
                  status === tab.value
                    ? "border-forest text-ink"
                    : "border-transparent text-muted hover:text-ink",
                )}
              >
                {tab.value === "ALL" ? (
                  <>
                    <span className="sm:hidden">All</span>
                    <span className="hidden sm:inline">{tab.label}</span>
                  </>
                ) : tab.value === "FORCE_CLOSED" ? (
                  <>
                    <span className="sm:hidden">Forced</span>
                    <span className="hidden sm:inline">{tab.label}</span>
                  </>
                ) : (
                  tab.label
                )}
                <span className="font-mono text-[10px] text-muted">
                  {counts[tab.value]}
                </span>
              </button>
            ))}
          </div>
        </div>

        {query.isError && (
          <div className="mt-6 flex items-start gap-3 border border-[#e8cbc4] bg-rust-soft/60 px-4 py-4">
            <span className="mt-0.5 text-rust">!</span>
            <div className="flex-1">
              <p className="text-[13px] font-semibold text-ink">
                The floor could not be loaded
              </p>
              <p className="mt-0.5 text-[12px] text-muted">
                {query.error instanceof Error
                  ? query.error.message
                  : "Unexpected error."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void query.refetch()}
              className="btn btn-secondary btn-sm"
            >
              Retry
            </button>
          </div>
        )}

        <div className="mt-5 border border-line bg-surface/35">
          <div className="hidden grid-cols-[minmax(0,1.65fr)_minmax(0,0.95fr)_minmax(0,1.1fr)_minmax(0,0.9fr)_132px] gap-5 border-b border-line bg-paper-deep/45 px-5 py-2.5 md:grid">
            {["Auction", "Lowest quote", "Current close", "Forced close", "Status"].map(
              (heading) => (
                <span key={heading} className="eyebrow">
                  {heading}
                </span>
              ),
            )}
          </div>

          {query.isLoading ? (
            <ListSkeleton />
          ) : auctions.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="No auctions on this view"
                description={
                  search
                    ? `Nothing matches “${search}”. Try a different reference or lane.`
                    : "Open an auction to start collecting competing freight quotes."
                }
                action={
                  search ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch("");
                        setStatus("ALL");
                      }}
                      className="btn btn-secondary"
                    >
                      Clear filters
                    </button>
                  ) : (
                    <Link to="/auctions/new" className="btn btn-primary">
                      <PlusIcon className="size-3.5" />
                      Open an auction
                    </Link>
                  )
                }
              />
            </div>
          ) : (
            <div>
              {auctions.map((auction) => (
                <AuctionRow key={auction.id} auction={auction} now={now} />
              ))}
            </div>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] text-muted">
          <ShieldIcon className="size-3.5 text-moss" />
          <span>
            Every extension is logged with its reason. A bid after the forced close
            is rejected by the server.
          </span>
        </div>
      </section>
    </div>
  );
}

function StatCell({
  cell,
  index,
  label,
  value,
  note,
}: {
  cell: 1 | 2 | 3 | 4;
  index: string;
  label: string;
  value: string;
  note: string;
}) {
  return (
    <div
      className={cn(
        "px-4 py-4 sm:px-5",
        cell % 2 === 1 && "border-r border-line",
        cell < 3 && "border-b border-line sm:border-b-0",
        cell !== 4 && "sm:border-r sm:border-line",
      )}
    >
      <div className="flex items-center justify-between">
        <span className="eyebrow text-[9px]">{label}</span>
        <span className="font-mono text-[9px] text-line-strong">{index}</span>
      </div>
      <p className="mono mt-2.5 text-[30px] leading-none tracking-[-0.03em] text-ink">
        {value}
      </p>
      <p className="mt-1.5 text-[10.5px] text-muted">{note}</p>
    </div>
  );
}

function AuctionRow({ auction, now }: { auction: RfqSummary; now: number }) {
  const close = new Date(auction.bidCloseAt).getTime();
  const windowOpens =
    close - auction.config.triggerWindowMinutes * 60_000;
  const isWindowOpen =
    auction.status === "ACTIVE" && now >= windowOpens && now < close;

  return (
    <Link
      to={`/auctions/${auction.id}`}
      className={cn(
        "group relative block border-b border-line border-l-2 bg-surface/40 px-4 py-4 transition-colors last:border-b-0 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-forest/25 md:grid md:grid-cols-[minmax(0,1.65fr)_minmax(0,0.95fr)_minmax(0,1.1fr)_minmax(0,0.9fr)_132px] md:items-center md:gap-5 md:px-5",
        auction.status === "ACTIVE"
          ? "border-l-forest/70"
          : "border-l-transparent",
      )}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-muted">
            {auction.reference}
          </span>
          {auction.serviceType && (
            <span className="border border-line bg-paper px-1.5 py-[2px] font-mono text-[8.5px] uppercase tracking-wide text-muted">
              {auction.serviceType}
            </span>
          )}
        </div>
        <h3 className="mt-1 truncate text-[14.5px] font-semibold tracking-[-0.005em] text-ink">
          {auction.name}
        </h3>
        <p className="mt-0.5 flex items-center gap-1.5 truncate text-[11.5px] text-muted">
          {auction.origin}
          <ArrowRightIcon className="size-3 text-line-strong" />
          {auction.destination}
          <span className="text-line-strong">·</span>
          Pickup {formatDate(auction.pickupDate)}
        </p>
      </div>

      <div className="mt-3 md:mt-0">
        {auction.lowestBid ? (
          <>
            <p className="mono text-[16px] font-medium leading-none tracking-[-0.02em] text-ink">
              {formatMoney(auction.lowestBid.totalCharges, auction.currency)}
            </p>
            <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted">
              <SupplierAvatar name={auction.lowestBid.supplierName} size="sm" />
              <span className="truncate">{auction.lowestBid.supplierName}</span>
            </p>
          </>
        ) : (
          <p className="text-[12px] text-muted">No quotes yet</p>
        )}
      </div>

      <div className="mt-3 flex items-end justify-between gap-3 md:mt-0 md:block">
        <div>
          {auction.status === "ACTIVE" ? (
            <>
              <Countdown
                target={auction.bidCloseAt}
                now={now}
                className="text-[15px] font-medium leading-none text-ink"
              />
              <p className="mt-1 text-[10.5px] text-muted">
                closes {formatTime(auction.bidCloseAt)}
              </p>
            </>
          ) : auction.status === "SCHEDULED" ? (
            <>
              <p className="text-[12px] font-medium text-ink">
                Opens {formatDateTimeShort(auction.bidStartAt)}
              </p>
              <p className="mt-1 text-[10.5px] text-muted">
                {formatRelative(auction.bidStartAt, now)}
              </p>
            </>
          ) : (
            <>
              <p className="text-[12px] font-medium text-ink">
                {auction.status === "FORCE_CLOSED" ? "Force-closed" : "Closed"}{" "}
                {formatRelative(auction.bidCloseAt, now)}
              </p>
              <p className="mt-1 text-[10.5px] text-muted">
                {formatDateTimeShort(auction.bidCloseAt)}
              </p>
            </>
          )}
        </div>
        <div className="mt-2 md:mt-2">
          {isWindowOpen ? (
            <span className="inline-flex items-center gap-1.5 border border-[#e5cfaa] bg-amber-soft px-1.5 py-[3px] font-mono text-[8.5px] uppercase tracking-[0.08em] text-amber">
              <span className="status-dot live-ping" />
              Window open
            </span>
          ) : (
            <span className="font-mono text-[9px] uppercase tracking-[0.06em] text-muted">
              {auction.config.triggerWindowMinutes}m window · +
              {auction.config.extensionMinutes}m
            </span>
          )}
        </div>
      </div>

      <div className="mt-2 md:mt-0">
        <p className="text-[12px] text-ink">
          {formatDateTimeShort(auction.forcedCloseAt)}
        </p>
        <p className="mt-1 text-[10.5px] text-muted">Hard stop</p>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line/70 pt-3 md:mt-0 md:border-t-0 md:pt-0">
        <div>
          <StatusPill status={auction.status} />
          <p className="mt-1.5 text-[9.5px] text-muted">
            {auction.bidCount > 0
              ? `${pluralize(auction.bidCount, "quote")} · ${pluralize(auction.supplierCount, "supplier")}`
              : "Awaiting first quote"}
            {auction.extensionCount > 0 && (
              <span className="text-amber">
                {" "}
                · +{auction.extensionCount}
              </span>
            )}
          </p>
        </div>
        <ArrowUpRightIcon className="size-4 text-line-strong transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-forest" />
      </div>
    </Link>
  );
}

function ListSkeleton() {
  return (
    <div>
      {Array.from({ length: 5 }).map((_, index) => (
        <div
          key={index}
          className="grid gap-5 border-b border-line px-5 py-5 last:border-b-0 md:grid-cols-[minmax(0,1.65fr)_minmax(0,0.95fr)_minmax(0,1.1fr)_minmax(0,0.9fr)_132px]"
        >
          <div className="space-y-2">
            <div className="skeleton h-2 w-20" />
            <div className="skeleton h-3.5 w-2/3" />
            <div className="skeleton h-2 w-1/2" />
          </div>
          <div className="skeleton h-5 w-24" />
          <div className="skeleton h-5 w-28" />
          <div className="skeleton h-4 w-24" />
          <div className="skeleton h-6 w-20" />
        </div>
      ))}
    </div>
  );
}
