import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import type { RfqDetail, TriggerType } from "@gavel/shared";
import {
  SERVICE_TYPE_LABELS,
  TRIGGER_LABELS,
} from "@gavel/shared";
import { api, ApiError } from "../lib/api";
import {
  formatDate,
  formatDateTimeShort,
  formatDay,
  formatRelative,
  pluralize,
} from "../lib/format";
import { cn } from "../lib/cn";
import { AuctionClock } from "../components/AuctionClock";
import { ActivityFeed } from "../components/ActivityFeed";
import { BidForm } from "../components/BidForm";
import { EmptyState } from "../components/EmptyState";
import { Leaderboard } from "../components/Leaderboard";
import { StatusPill } from "../components/StatusPill";
import { useToast } from "../components/Toasts";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  CopyIcon,
  InfoIcon,
  RefreshIcon,
  ShieldIcon,
} from "../components/Icons";

export function AuctionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();

  const query = useQuery({
    queryKey: ["auction", id],
    queryFn: () => api.getAuction(id as string),
    enabled: Boolean(id),
    refetchInterval: (current) =>
      current.state.data?.status === "ACTIVE" ? 6_000 : false,
  });

  const copyReference = useMutation({
    mutationFn: async (reference: string) => {
      await navigator.clipboard.writeText(reference);
      return reference;
    },
    onSuccess: (reference) => {
      toast.push({
        tone: "info",
        title: "Reference copied",
        description: reference,
      });
    },
    onError: () => {
      toast.push({
        tone: "error",
        title: "Could not copy",
        description: "Your browser blocked clipboard access.",
      });
    },
  });

  if (query.isLoading) return <DetailSkeleton />;

  if (query.isError || !query.data) {
    const isNotFound =
      query.error instanceof ApiError && query.error.status === 404;
    return (
      <div className="shell page-enter py-16">
        <EmptyState
          title={isNotFound ? "Auction not found" : "Could not load this auction"}
          description={
            isNotFound
              ? "The reference may have been removed, or the link is incomplete."
              : "The auction service did not respond. Try again in a moment."
          }
          action={
            <div className="flex gap-2">
              <Link to="/" className="btn btn-secondary">
                Back to auctions
              </Link>
              <button
                type="button"
                onClick={() => void query.refetch()}
                className="btn btn-primary"
              >
                Retry
              </button>
            </div>
          }
        />
      </div>
    );
  }

  const auction = query.data;

  return (
    <div className="shell page-enter pt-7 sm:pt-10">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-muted transition-colors hover:text-ink"
      >
        <ArrowLeftIcon className="size-3.5" />
        All auctions
      </Link>

      <header className="mt-5 border-b border-line pb-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <StatusPill status={auction.status} />
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                {auction.reference}
              </span>
              <span className="text-line-strong">·</span>
              <span className="text-[11px] text-muted">
                Opened {formatRelative(auction.createdAt)}
              </span>
            </div>

            <h1 className="mt-2.5 max-w-[760px] text-balance font-serif text-[38px] leading-[1.02] tracking-[-0.015em] text-ink sm:text-[46px]">
              {auction.name}
            </h1>

            <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[13px] text-ink-soft">
              <span className="font-medium">{auction.origin}</span>
              <ArrowRightIcon className="size-3.5 text-line-strong" />
              <span className="font-medium">{auction.destination}</span>
              <span className="text-line-strong">·</span>
              <span>{SERVICE_TYPE_LABELS[auction.serviceType]}</span>
              <span className="text-line-strong">·</span>
              <span>Pickup {formatDate(auction.pickupDate)}</span>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {auction.canBid && (
              <a href="#submit-quote" className="btn btn-primary btn-sm lg:hidden">
                Submit a quote
                <ArrowRightIcon className="size-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={() => copyReference.mutate(auction.reference)}
              className="btn btn-secondary btn-sm"
            >
              <CopyIcon className="size-3.5" />
              Copy reference
            </button>
            <button
              type="button"
              onClick={() => void query.refetch()}
              className="btn btn-secondary btn-sm"
              aria-label="Refresh auction"
              disabled={query.isFetching}
            >
              <RefreshIcon
                className={cn("size-3.5", query.isFetching && "animate-spin")}
              />
            </button>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <MetaChip
            label={`${pluralize(auction.supplierCount, "supplier")} · ${pluralize(auction.bidCount, "quote")}`}
          />
          <MetaChip label={`${pluralize(auction.extensionCount, "extension")} triggered`} />
          <MetaChip label={auction.currency} />
          <MetaChip
            label={`${auction.config.triggerWindowMinutes}m window · +${auction.config.extensionMinutes}m`}
          />
        </div>
      </header>

      <div className="mt-6">
        <AuctionClock auction={auction} />
      </div>

      <div className="mt-7 flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-7">
        <div className="contents lg:block lg:min-w-0 lg:space-y-7">
          <div className="order-1">
            <Leaderboard auction={auction} />
          </div>

          <div className="order-3">
            <ActivityFeed activity={auction.activity} />
          </div>
        </div>

        <aside className="contents lg:col-start-2 lg:row-start-1 lg:block lg:space-y-5">
          <div className="order-2" id="submit-quote">
            <BidForm auction={auction} />
          </div>
          <div className="order-4 space-y-5">
            <RulesCard auction={auction} />
            <ShipmentCard auction={auction} />
          </div>
        </aside>
      </div>
    </div>
  );
}

function MetaChip({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center border border-line bg-surface px-2 py-1 font-mono text-[9px] uppercase tracking-[0.06em] text-muted">
      {label}
    </span>
  );
}

function RulesCard({ auction }: { auction: RfqDetail }) {
  const triggers: Array<{ type: TriggerType; enabled: boolean }> = [
    { type: "BID_RECEIVED", enabled: auction.config.triggerOnBid },
    {
      type: "ANY_RANK_CHANGE",
      enabled: auction.config.triggerOnAnyRankChange,
    },
    { type: "L1_RANK_CHANGE", enabled: auction.config.triggerOnL1Change },
  ];

  const remainingHeadroom = Math.max(
    0,
    Math.round(
      (new Date(auction.forcedCloseAt).getTime() -
        new Date(auction.bidCloseAt).getTime()) /
        60_000,
    ),
  );
  const possibleExtensions = Math.floor(
    remainingHeadroom / auction.config.extensionMinutes,
  );

  return (
    <section className="panel" aria-label="Auction configuration">
      <div className="panel-heading">
        <h2 className="font-serif text-[20px] leading-none text-ink">
          Extension rules
        </h2>
        <ShieldIcon className="size-3.5 text-muted" />
      </div>
      <div className="p-5">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="eyebrow text-[9px]">Trigger window</p>
            <p className="mono mt-1.5 text-[24px] leading-none tracking-[-0.03em] text-ink">
              {auction.config.triggerWindowMinutes}
              <span className="ml-1 text-[11px] tracking-normal text-muted">
                min
              </span>
            </p>
            <p className="mt-1.5 text-[10px] leading-4 text-muted">
              Watches the final stretch before close.
            </p>
          </div>
          <div className="border-l border-line pl-4">
            <p className="eyebrow text-[9px]">Extension</p>
            <p className="mono mt-1.5 text-[24px] leading-none tracking-[-0.03em] text-ink">
              +{auction.config.extensionMinutes}
              <span className="ml-1 text-[11px] tracking-normal text-muted">
                min
              </span>
            </p>
            <p className="mt-1.5 text-[10px] leading-4 text-muted">
              Added each time a trigger fires.
            </p>
          </div>
        </div>

        <div className="mt-5 border-t border-line pt-4">
          <p className="eyebrow text-[9px]">Armed triggers</p>
          <ul className="mt-2.5 space-y-2">
            {triggers.map((trigger) => (
              <li
                key={trigger.type}
                className={cn(
                  "flex items-center gap-2 text-[11.5px]",
                  trigger.enabled ? "text-ink-soft" : "text-muted/60",
                )}
              >
                <span
                  className={cn(
                    "flex size-4 items-center justify-center rounded-full border",
                    trigger.enabled
                      ? "border-[#c5dbc7] bg-[#eef4ea] text-forest"
                      : "border-line bg-paper text-line-strong",
                  )}
                >
                  {trigger.enabled ? (
                    <CheckIcon className="size-2.5" />
                  ) : (
                    <span className="block h-px w-1.5 bg-current" />
                  )}
                </span>
                {TRIGGER_LABELS[trigger.type]}
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-4 border-t border-line pt-4 text-[10.5px] leading-[1.55] text-muted">
          <p className="flex items-start gap-2">
            <InfoIcon className="mt-0.5 size-3.5 shrink-0 text-moss" />
            <span>
              The ceiling allows up to{" "}
              <span className="font-medium text-ink-soft">
                {possibleExtensions} more extension{possibleExtensions === 1 ? "" : "s"}
              </span>{" "}
              at the current headroom. Bidding stops at{" "}
              {formatDay(auction.forcedCloseAt)} regardless.
            </span>
          </p>
        </div>
      </div>
    </section>
  );
}

function ShipmentCard({ auction }: { auction: RfqDetail }) {
  return (
    <section className="panel" aria-label="Shipment details">
      <div className="panel-heading">
        <h2 className="font-serif text-[20px] leading-none text-ink">
          Shipment
        </h2>
      </div>
      <dl className="divide-y divide-line text-[11.5px]">
        <DetailRow label="Pickup date" value={formatDate(auction.pickupDate)} />
        <DetailRow label="Service" value={SERVICE_TYPE_LABELS[auction.serviceType]} />
        <DetailRow label="Currency" value={auction.currency} mono />
        <DetailRow
          label="Bidding opened"
          value={formatDateTimeShort(auction.bidStartAt)}
        />
        <DetailRow label="Hard stop" value={formatDateTimeShort(auction.forcedCloseAt)} />
      </dl>
    </section>
  );
}

function DetailRow({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-5 py-2.5">
      <dt className="text-muted">{label}</dt>
      <dd className={cn("text-right text-ink-soft", mono && "font-mono text-[10.5px]")}>
        {value}
      </dd>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="shell pt-10">
      <div className="skeleton h-3 w-24" />
      <div className="mt-6 flex gap-2">
        <div className="skeleton h-6 w-16" />
        <div className="skeleton h-6 w-24" />
      </div>
      <div className="skeleton mt-4 h-12 w-2/3" />
      <div className="skeleton mt-3 h-4 w-1/2" />
      <div className="skeleton mt-7 h-[210px] w-full" />
      <div className="mt-7 grid gap-7 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="skeleton h-[440px]" />
        <div className="space-y-5">
          <div className="skeleton h-[520px]" />
          <div className="skeleton h-[180px]" />
        </div>
      </div>
    </div>
  );
}
